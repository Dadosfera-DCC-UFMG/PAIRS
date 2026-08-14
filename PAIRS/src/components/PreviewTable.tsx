import type { PreviewSQLResponse } from '../api/types'

export function PreviewTable({ data }: { data: PreviewSQLResponse }) {
  if (!data.rows.length) {
    return (
      <p className="border-t border-[var(--border)] px-5 py-5 text-sm text-[var(--text-muted)]">
        A consulta executou, mas não retornou linhas.
      </p>
    )
  }

  return (
    <div className="max-h-80 overflow-auto border-t border-[var(--border)]">
      <table className="w-full min-w-max text-left text-sm">
        <thead className="sticky top-0 bg-[var(--subtle)]">
          <tr>
            {Object.keys(data.rows[0]).map((column) => (
              <th key={column} className="border-b border-[var(--border)] px-4 py-2.5 font-mono text-xs font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-[var(--border)] last:border-0">
              {Object.values(row).map((value, columnIndex) => (
                <td key={columnIndex} className="max-w-80 truncate px-4 py-2.5 font-mono text-xs" title={String(value)}>
                  {String(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {data.truncated && (
        <p className="border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--text-muted)]">
          Exibindo uma amostra{data.total ? ` de ${data.total} linhas` : ' do resultado'}.
        </p>
      )}
    </div>
  )
}
