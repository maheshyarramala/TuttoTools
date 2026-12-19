export type SqlDialectOption = 'sql' | 'postgresql' | 'mysql' | 'sqlite' | 'tsql';
export type SqlKeywordCaseOption = 'upper' | 'lower' | 'preserve';
export type SqlIndentOption = 2 | 4;

export interface SqlFormatOptions {
  language?: SqlDialectOption;
  keywordCase?: SqlKeywordCaseOption;
  tabWidth?: SqlIndentOption;
}

export interface SqlFormatResult {
  ok: boolean;
  output?: string;
  error?: string;
}

export const SQL_DIALECT_LABELS: Record<SqlDialectOption, string> = {
  sql: 'Standard SQL',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  sqlite: 'SQLite',
  tsql: 'T-SQL (SQL Server)',
};

export const SAMPLE_SQL = `select u.id, u.full_name, count(o.id) as total_orders, sum(o.amount) as revenue from users u inner join orders o on o.user_id = u.id where o.status = 'completed' and o.created_at >= '2026-01-01' group by u.id, u.full_name having count(o.id) >= 2 order by revenue desc limit 25;`;
