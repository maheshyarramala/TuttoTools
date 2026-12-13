import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import CssFormatterTool from '../tools/developer/CssFormatterTool';
import HashGeneratorTool from '../tools/developer/HashGeneratorTool';
import HtmlFormatterTool from '../tools/developer/HtmlFormatterTool';
import JavaScriptFormatterTool from '../tools/developer/JavaScriptFormatterTool';
import JsonFormatterTool from '../tools/developer/JsonFormatterTool';
import JwtDecoderTool from '../tools/developer/JwtDecoderTool';
import MarkdownEditorTool from '../tools/developer/MarkdownEditorTool';
import RegexTesterTool from '../tools/developer/RegexTesterTool';
import SqlFormatterTool from '../tools/developer/SqlFormatterTool';
import TextDiffCheckerTool from '../tools/developer/TextDiffCheckerTool';
import TimestampConverterTool from '../tools/developer/TimestampConverterTool';
import UrlEncoderDecoderTool from '../tools/developer/UrlEncoderDecoderTool';
import UuidGeneratorTool from '../tools/developer/UuidGeneratorTool';
import XmlFormatterTool from '../tools/developer/XmlFormatterTool';
import YamlFormatterTool from '../tools/developer/YamlFormatterTool';

function wrap(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Phase 5 Developer Tools — Interactive UI Verification (All 15 Tools)', () => {
  it('#25 JSON Formatter & Validator formats valid JSON and alerts on invalid JSON', async () => {
    const user = userEvent.setup();
    wrap(<JsonFormatterTool tool={getToolBySlug('json-formatter')!} />);

    const input = screen.getByLabelText('JSON Input');
    fireEvent.change(input, { target: { value: '{"b":1,"a":2}' } });
    await user.click(screen.getByRole('button', { name: /Format JSON/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/Valid JSON/i);
    const output = screen.getByLabelText('Formatted / Minified JSON') as HTMLTextAreaElement;
    expect(output.value).toContain('"b": 1');

    fireEvent.change(input, { target: { value: '{bad json' } });
    await user.click(screen.getByRole('button', { name: /Validate/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('#26 XML Formatter & Validator formats valid XML and flags unclosed tags', async () => {
    const user = userEvent.setup();
    wrap(<XmlFormatterTool tool={getToolBySlug('xml-formatter')!} />);

    const input = screen.getByLabelText('XML Input');
    fireEvent.change(input, { target: { value: '<root><child>ok</child></root>' } });
    await user.click(screen.getByRole('button', { name: /Format XML/i }));

    expect(await screen.findByText(/Valid XML/i)).toBeInTheDocument();
    expect((screen.getByLabelText('Formatted / Minified XML') as HTMLTextAreaElement).value).toContain(
      '<child>ok</child>',
    );

    fireEvent.change(input, { target: { value: '<root><broken></root>' } });
    await user.click(screen.getByRole('button', { name: /Validate/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('#27 HTML Formatter & Minifier formats and minifies HTML safely', async () => {
    const user = userEvent.setup();
    wrap(<HtmlFormatterTool tool={getToolBySlug('html-formatter')!} />);

    const input = screen.getByLabelText('HTML Input');
    fireEvent.change(input, { target: { value: '<div><p>Toolora</p></div>' } });
    await user.click(screen.getByRole('button', { name: /Format HTML/i }));

    expect(await screen.findByText(/HTML processed locally/i)).toBeInTheDocument();
  });

  it('#28 CSS Formatter & Minifier formats and minifies CSS', async () => {
    const user = userEvent.setup();
    wrap(<CssFormatterTool tool={getToolBySlug('css-formatter')!} />);

    const input = screen.getByLabelText('CSS Input');
    fireEvent.change(input, { target: { value: '.a{color:red;margin:0;}' } });
    await user.click(screen.getByRole('button', { name: /Minify CSS/i }));

    expect(await screen.findByText(/CSS processed locally/i)).toBeInTheDocument();
    expect((screen.getByLabelText('Formatted / Minified CSS') as HTMLTextAreaElement).value).toBe(
      '.a{color:red;margin:0}',
    );
  });

  it('#29 JavaScript Formatter & Minifier formats and minifies JS via AST', async () => {
    const user = userEvent.setup();
    wrap(<JavaScriptFormatterTool tool={getToolBySlug('javascript-formatter')!} />);

    const input = screen.getByLabelText('JavaScript Input');
    fireEvent.change(input, { target: { value: 'const x=1+2;console.log(x);' } });
    await user.click(screen.getByRole('button', { name: /Format JS/i }));

    expect(await screen.findByText(/JavaScript processed locally/i)).toBeInTheDocument();
  });

  it('#30 SQL Formatter formats SQL queries cleanly', async () => {
    const user = userEvent.setup();
    wrap(<SqlFormatterTool tool={getToolBySlug('sql-formatter')!} />);

    const input = screen.getByLabelText('SQL Query Input');
    fireEvent.change(input, { target: { value: 'select id from users where active = 1;' } });
    await user.click(screen.getByRole('button', { name: /Format SQL/i }));

    expect(await screen.findByText(/SQL formatted locally/i)).toBeInTheDocument();
    expect((screen.getByLabelText('Formatted SQL Output') as HTMLTextAreaElement).value).toContain(
      'SELECT',
    );
  });

  it('#31 Regex Tester evaluates patterns and renders match details', async () => {
    const user = userEvent.setup();
    wrap(<RegexTesterTool tool={getToolBySlug('regex-tester')!} />);

    await user.click(screen.getByRole('button', { name: /Test Regex/i }));
    expect(await screen.findByText(/2 matches found/i)).toBeInTheDocument();
    expect(screen.getAllByText(/support@tuttotools\.app/i).length).toBeGreaterThanOrEqual(2);
  });

  it('#32 UUID Generator generates fresh bulk RFC 4122 v4 UUIDs', async () => {
    const user = userEvent.setup();
    wrap(<UuidGeneratorTool tool={getToolBySlug('uuid-generator')!} />);

    const countInput = screen.getByLabelText(/Quantity/i);
    fireEvent.change(countInput, { target: { value: '10' } });
    await user.click(screen.getByRole('button', { name: /Generate UUIDs/i }));

    expect(screen.getByText(/Generated RFC 4122 v4 UUIDs \(10\)/i)).toBeInTheDocument();
  });

  it('#33 Hash Generator computes SHA-256 digests locally via Web Crypto', async () => {
    const user = userEvent.setup();
    wrap(<HashGeneratorTool tool={getToolBySlug('hash-generator')!} />);

    const textArea = screen.getByLabelText(/Text to Hash/i);
    fireEvent.change(textArea, { target: { value: 'hello' } });
    await user.click(screen.getByRole('button', { name: /Generate Hashes/i }));

    expect(
      await screen.findByText(
        '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
      ),
    ).toBeInTheDocument();
  });

  it('#34 URL Encoder & Decoder encodes and decodes query strings', async () => {
    const user = userEvent.setup();
    wrap(<UrlEncoderDecoderTool tool={getToolBySlug('url-encoder-decoder')!} />);

    const input = screen.getByLabelText('Input Text or URL');
    fireEvent.change(input, { target: { value: 'hello world & more' } });
    await user.click(screen.getByRole('button', { name: /^Encode$/i }));

    expect((screen.getByLabelText('Encoded / Decoded Result') as HTMLTextAreaElement).value).toBe(
      'hello%20world%20%26%20more',
    );
  });

  it('#35 JWT Decoder shows prominent non-verification warning and decodes sample token', async () => {
    const user = userEvent.setup();
    wrap(<JwtDecoderTool tool={getToolBySlug('jwt-decoder')!} />);

    expect(
      screen.getByText(/Inspection Only — Cryptographic Signature Is NOT Verified/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Load sample JWT/i }));
    expect(await screen.findByText(/HS256 · JWT/i)).toBeInTheDocument();
    expect((screen.getByLabelText('Decoded Payload (JSON)') as HTMLTextAreaElement).value).toContain(
      'user_12345',
    );
  });

  it('#36 Unix Timestamp Converter converts epoch timestamps to ISO 8601', async () => {
    const user = userEvent.setup();
    wrap(<TimestampConverterTool tool={getToolBySlug('timestamp-converter')!} />);

    const unixInput = screen.getByLabelText('Unix Timestamp');
    fireEvent.change(unixInput, { target: { value: '1700000000' } });
    await user.click(screen.getByRole('button', { name: /Convert Timestamp/i }));

    expect(screen.getByText('2023-11-14T22:13:20.000Z')).toBeInTheDocument();
  });

  it('#37 YAML Formatter & Validator converts YAML to JSON and formats YAML', async () => {
    const user = userEvent.setup();
    wrap(<YamlFormatterTool tool={getToolBySlug('yaml-formatter')!} />);

    const input = screen.getByLabelText('YAML or JSON Input');
    fireEvent.change(input, { target: { value: 'app: toolora\nphase: 5' } });
    await user.click(screen.getByRole('button', { name: /YAML → JSON/i }));

    expect((screen.getByLabelText('JSON Output') as HTMLTextAreaElement).value).toContain(
      '"app": "toolora"',
    );
  });

  it('#38 Markdown Editor & Preview renders sanitized HTML and strips XSS scripts', () => {
    wrap(<MarkdownEditorTool tool={getToolBySlug('markdown-editor-previewer')!} />);

    const editor = screen.getByLabelText('Markdown Editor');
    fireEvent.change(editor, {
      target: { value: '# Safe Title\n\n<script>alert(1)</script><img src=x onerror=alert(1)>' },
    });

    const preview = screen.getByLabelText('Sanitized Markdown preview');
    expect(preview.innerHTML).toContain('<h1>Safe Title</h1>');
    expect(preview.innerHTML).not.toContain('<script');
    expect(preview.innerHTML).not.toContain('onerror');
  });

  it('#39 Text / Code Diff Checker compares original and modified text and switches views', async () => {
    const user = userEvent.setup();
    wrap(<TextDiffCheckerTool tool={getToolBySlug('text-code-diff')!} />);

    await user.click(screen.getByRole('button', { name: /Compare Texts/i }));
    expect(await screen.findByText(/\+\d+ added/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Unified Diff/i }));
    expect(screen.getByRole('button', { name: /Download \.diff/i })).toBeInTheDocument();
  });
});
