import { useState } from 'react'
import { Button, Chip, Modal } from '../components/ui'
import { DownloadIcon } from '../components/icons'
import { educatorApi, type ImportResult } from './api'

/** Upload a filled-in template: preview with errors first, then save everything (or nothing). */
export function ImportDialog({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setFile(null)
    setPreview(null)
    setError(null)
  }
  const close = () => {
    reset()
    onClose()
  }

  const check = async (f: File) => {
    setFile(f)
    setPreview(null)
    setError(null)
    setBusy(true)
    try {
      setPreview(await educatorApi.importFile(f, false))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const commit = async () => {
    if (!file) return
    setBusy(true)
    try {
      const r = await educatorApi.importFile(file, true)
      if (r.committed) {
        reset()
        onImported()
      } else setPreview(r)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const changes = preview ? preview.counts.create + preview.counts.update : 0

  return (
    <Modal open={open} labelledBy="import-title" wide>
      <div className="-m-2 max-h-[80vh] overflow-y-auto p-2">
        <h2 id="import-title" className="font-serif text-2xl text-navy-900">
          Import questions
        </h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>
            Download the{' '}
            <a href={educatorApi.templateUrl} className="inline-flex items-center gap-1 font-medium text-navy-700 underline">
              <DownloadIcon className="size-3.5" /> Excel template
            </a>{' '}
            and fill in one question per row (instructions are in the second sheet).
          </li>
          <li>Upload it here. You’ll see a preview, and nothing is saved until you confirm.</li>
        </ol>

        <label className="mt-5 flex cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-navy-200 bg-navy-50/50 px-6 py-6 text-sm text-navy-700 hover:bg-navy-50">
          <input
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) check(f)
              e.target.value = ''
            }}
          />
          {file ? `Selected: ${file.name} · choose another` : 'Choose an .xlsx or .csv file'}
        </label>

        {busy && <p className="mt-4 text-sm text-muted">Checking the file…</p>}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {preview && !busy && (
          <div className="mt-5">
            <p className="text-sm text-ink">
              {preview.counts.create} new · {preview.counts.update} updated · {preview.counts.unchanged} unchanged
              {preview.errorCount > 0 && (
                <strong className="text-red-700"> · {preview.errorCount} row{preview.errorCount > 1 ? 's' : ''} need fixing</strong>
              )}
            </p>
            <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto rounded-xl ring-1 ring-line">
              {preview.rows.map((r) => (
                <li key={r.row} className={`px-4 py-2.5 text-sm ${r.errors.length ? 'bg-red-50/60' : ''}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-12 text-xs text-muted">Row {r.row}</span>
                    <span className="font-mono text-xs font-medium text-navy-700">{r.code || '—'}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{r.text}</span>
                    {!r.errors.length && <Chip tone={r.action === 'create' ? 'navy' : 'muted'}>{r.action === 'create' ? 'New' : r.action === 'update' ? 'Update' : 'Same'}</Chip>}
                  </div>
                  {r.errors.map((e) => (
                    <p key={e} className="ml-14 text-xs text-red-700">
                      {e}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            {preview.errorCount > 0 && (
              <p className="mt-2 text-xs text-muted">Fix these rows in your spreadsheet and upload it again. Nothing has been saved.</p>
            )}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={commit} disabled={!preview || preview.errorCount > 0 || changes === 0 || busy}>
            {changes ? `Save ${changes} question${changes > 1 ? 's' : ''}` : 'Nothing to save'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
