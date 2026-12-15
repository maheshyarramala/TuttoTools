export interface RegexExplanationToken {
  token: string;
  category: 'anchor' | 'class' | 'group' | 'quantifier' | 'alternation' | 'escape' | 'literal';
  description: string;
}

export interface RegexExplanationResult {
  tokens: RegexExplanationToken[];
  flagDescriptions: string[];
}

const FLAG_MAP: Record<string, string> = {
  g: 'g (Global): Find all matches rather than stopping after the first match.',
  i: 'i (Case-insensitive): Match uppercase and lowercase letters identically.',
  m: 'm (Multiline): ^ and $ match the start and end of each line.',
  s: 's (DotAll): Dot (.) also matches newline characters.',
  u: 'u (Unicode): Treat pattern as a sequence of Unicode code points.',
};

const ESCAPE_MAP: Record<string, string> = {
  '\\d': 'Any digit (0–9)',
  '\\D': 'Any non-digit character',
  '\\w': 'Any word character (A–Z, a–z, 0–9, _)',
  '\\W': 'Any non-word character',
  '\\s': 'Any whitespace character (space, tab, newline)',
  '\\S': 'Any non-whitespace character',
  '\\b': 'Word boundary',
  '\\B': 'Non-word boundary',
  '\\n': 'Newline character',
  '\\r': 'Carriage return',
  '\\t': 'Tab character',
};

export function explainRegexPattern(pattern: string, flags = ''): RegexExplanationResult {
  const tokens: RegexExplanationToken[] = [];
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      const seq = pattern.slice(i, i + 2);
      if (ESCAPE_MAP[seq]) {
        tokens.push({
          token: seq,
          category: seq === '\\b' || seq === '\\B' ? 'anchor' : 'class',
          description: ESCAPE_MAP[seq],
        });
      } else {
        tokens.push({
          token: seq,
          category: 'escape',
          description: `Escaped literal "${pattern[i + 1]}"`,
        });
      }
      i += 2;
      continue;
    }

    if (ch === '^') {
      tokens.push({ token: '^', category: 'anchor', description: 'Start of string (or line with m flag)' });
      i += 1;
      continue;
    }
    if (ch === '$') {
      tokens.push({ token: '$', category: 'anchor', description: 'End of string (or line with m flag)' });
      i += 1;
      continue;
    }
    if (ch === '.') {
      tokens.push({ token: '.', category: 'class', description: 'Any character except newline (unless s flag)' });
      i += 1;
      continue;
    }
    if (ch === '|') {
      tokens.push({ token: '|', category: 'alternation', description: 'OR alternation (matches left or right branch)' });
      i += 1;
      continue;
    }
    if (ch === '[') {
      let end = i + 1;
      while (end < pattern.length) {
        if (pattern[end] === '\\') {
          end += 2;
          continue;
        }
        if (pattern[end] === ']') break;
        end += 1;
      }
      const cls = pattern.slice(i, Math.min(pattern.length, end + 1));
      const negated = cls.startsWith('[^');
      tokens.push({
        token: cls,
        category: 'class',
        description: negated
          ? `Negated character set: any character NOT in ${cls.slice(2, -1)}`
          : `Character set: any single character matching ${cls.slice(1, -1)}`,
      });
      i = end + 1;
      continue;
    }
    if (ch === '(') {
      if (pattern.startsWith('(?:', i)) {
        tokens.push({ token: '(?:', category: 'group', description: 'Start non-capturing group' });
        i += 3;
      } else if (pattern.startsWith('(?=', i)) {
        tokens.push({ token: '(?=', category: 'group', description: 'Start positive lookahead assertion' });
        i += 3;
      } else if (pattern.startsWith('(?!', i)) {
        tokens.push({ token: '(?!', category: 'group', description: 'Start negative lookahead assertion' });
        i += 3;
      } else if (pattern.startsWith('(?<=', i)) {
        tokens.push({ token: '(?<=', category: 'group', description: 'Start positive lookbehind assertion' });
        i += 4;
      } else if (pattern.startsWith('(?<!', i)) {
        tokens.push({ token: '(?<!', category: 'group', description: 'Start negative lookbehind assertion' });
        i += 4;
      } else if (pattern.startsWith('(?<', i)) {
        const close = pattern.indexOf('>', i + 3);
        if (close !== -1) {
          const name = pattern.slice(i + 3, close);
          tokens.push({ token: pattern.slice(i, close + 1), category: 'group', description: `Start named capturing group "${name}"` });
          i = close + 1;
        } else {
          tokens.push({ token: '(', category: 'group', description: 'Start capturing group' });
          i += 1;
        }
      } else {
        tokens.push({ token: '(', category: 'group', description: 'Start capturing group' });
        i += 1;
      }
      continue;
    }
    if (ch === ')') {
      tokens.push({ token: ')', category: 'group', description: 'End group' });
      i += 1;
      continue;
    }
    if (ch === '*' || ch === '+' || ch === '?') {
      const lazy = pattern[i + 1] === '?';
      const tok = lazy ? `${ch}?` : ch;
      const base =
        ch === '*' ? '0 or more times' : ch === '+' ? '1 or more times' : '0 or 1 time (optional)';
      tokens.push({
        token: tok,
        category: 'quantifier',
        description: `Quantifier: repeat ${base}${lazy ? ' (lazy / non-greedy)' : ''}`,
      });
      i += lazy ? 2 : 1;
      continue;
    }
    if (ch === '{') {
      const match = /^\{(\d+)(,(\d*))?\}(\?)?/.exec(pattern.slice(i));
      if (match) {
        const min = match[1];
        const hasComma = Boolean(match[2]);
        const max = match[3];
        const lazy = Boolean(match[4]);
        const desc = !hasComma
          ? `Exactly ${min} times`
          : max
            ? `Between ${min} and ${max} times`
            : `${min} or more times`;
        tokens.push({
          token: match[0],
          category: 'quantifier',
          description: `Quantifier: ${desc}${lazy ? ' (lazy)' : ''}`,
        });
        i += match[0].length;
        continue;
      }
    }

    // Group consecutive literals cleanly
    const start = i;
    while (i < pattern.length && !'\\^$.|[]()*+?{}'.includes(pattern[i])) {
      i += 1;
    }
    const lit = pattern.slice(start, Math.max(start + 1, i));
    if (i === start) i += 1;
    tokens.push({ token: lit, category: 'literal', description: `Match literal text "${lit}"` });
  }

  const flagDescriptions = [...new Set(flags.split(''))]
    .map((f) => FLAG_MAP[f])
    .filter(Boolean);

  return { tokens, flagDescriptions };
}

export interface SqlDiagnostic {
  level: 'error' | 'warning';
  message: string;
}

export interface SqlValidationSummary {
  valid: boolean;
  statementCount: number;
  diagnostics: SqlDiagnostic[];
}

export function validateSqlStructure(sql: string): SqlValidationSummary {
  const diagnostics: SqlDiagnostic[] = [];
  if (!sql.trim()) {
    return { valid: false, statementCount: 0, diagnostics: [{ level: 'error', message: 'SQL input is empty.' }] };
  }

  let inSingle = false;
  let inDouble = false;
  let inBlockComment = false;
  let inLineComment = false;
  let parenDepth = 0;
  let statements = 0;
  let hasContentInCurrent = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDouble) {
      if (inSingle && next === "'") {
        i += 1; // escaped quote
      } else {
        inSingle = !inSingle;
      }
      hasContentInCurrent = true;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      hasContentInCurrent = true;
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === '(') parenDepth += 1;
      if (ch === ')') {
        parenDepth -= 1;
        if (parenDepth < 0) {
          diagnostics.push({ level: 'error', message: `Unexpected closing parenthesis ")" at character ${i + 1}.` });
          parenDepth = 0;
        }
      }
      if (ch === ';') {
        if (hasContentInCurrent) statements += 1;
        hasContentInCurrent = false;
      } else if (!/\s/.test(ch)) {
        hasContentInCurrent = true;
      }
    }
  }

  if (hasContentInCurrent) statements += 1;
  if (inSingle) diagnostics.push({ level: 'error', message: "Unclosed single-quoted string literal (')." });
  if (inDouble) diagnostics.push({ level: 'error', message: 'Unclosed double-quoted identifier (").' });
  if (inBlockComment) diagnostics.push({ level: 'error', message: 'Unclosed block comment (/* ... */).' });
  if (parenDepth > 0) diagnostics.push({ level: 'error', message: `${parenDepth} unclosed opening parenthesis "(".` });

  // Strip comments & strings for heuristic clause checks
  const stripped = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''");

  if (/,\s*FROM\b/i.test(stripped)) {
    diagnostics.push({ level: 'error', message: 'Trailing comma detected immediately before FROM clause.' });
  }
  if (/\b(?:DELETE\s+FROM|UPDATE)\b[\s\S]*?(?:;|$)/i.test(stripped) && !/\bWHERE\b/i.test(stripped)) {
    diagnostics.push({ level: 'warning', message: 'UPDATE or DELETE statement has no WHERE clause (would affect all rows).' });
  }
  if (/\bSELECT\s+\*\b/i.test(stripped)) {
    diagnostics.push({ level: 'warning', message: 'SELECT * detected; consider listing explicit columns for production queries.' });
  }

  const hasErrors = diagnostics.some((d) => d.level === 'error');
  return { valid: !hasErrors, statementCount: statements, diagnostics };
}

/**
 * Generates an isolated srcDoc payload for <iframe sandbox="allow-scripts" /> (WITHOUT allow-same-origin).
 */
export function buildSandboxedPlaygroundSrcDoc(html: string, css: string, js: string): string {
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 16px; color: #0f172a; }
  ${safeCss}
</style>
</head>
<body>
${html}
<script>
(function () {
  var origError = console.error;
  function emit(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function (v) {
        if (typeof v === 'object') { try { return JSON.stringify(v); } catch (e) { return String(v); } }
        return String(v);
      }).join(' ');
      window.parent.postMessage({ source: 'toolora-sandbox', level: level, message: text }, '*');
    } catch (err) {
      if (origError) origError.call(console, 'Sandbox bridge error:', err);
    }
  }
  ['log', 'warn', 'error', 'info'].forEach(function (level) {
    var orig = console[level];
    console[level] = function () {
      emit(level, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (ev) {
    emit('error', [ev.message || 'Runtime error']);
  });
})();
</script>
<script>
try {
${safeJs}
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
}
</script>
</body>
</html>`;
}
