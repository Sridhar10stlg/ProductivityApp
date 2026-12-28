import { useState, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  ToggleButton,
  ToggleButtonGroup,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Chip,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import DescriptionIcon from '@mui/icons-material/Description';
import TableChartIcon from '@mui/icons-material/TableChart';
import { useImportWorklogMutation } from '../store/worklogApi';
import type { WorklogImportResult } from '../types/worklog.types';

export interface ExportFilters {
  from?: string;
  to?: string;
  q?: string;
  priority?: string;
  account?: string;
  noAccount?: boolean;
  nature?: string;
  status?: string;
  achievement?: boolean;
  incomplete?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Filters currently applied in the grid; the export can be limited to them */
  filters?: ExportFilters;
}

type Mode = 'import' | 'export';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const summary = (r: WorklogImportResult) =>
  `${r.preview ? 'Would import' : 'Imported'} ${plural(r.imported, 'entry', 'entries')}` +
  (r.achievements ? `, ${plural(r.achievements, 'achievement', 'achievements')}` : '') +
  (r.undated ? `, ${r.undated} without a date` : '') +
  `. ${r.duplicates > 0 ? `${r.duplicates} already in the Workbook (skipped${r.merged ? `, ${r.merged} gained a status or achievement` : ''}). ` : ''}` +
  (r.optionsAdded.accounts + r.optionsAdded.projects + r.optionsAdded.natures + r.optionsAdded.statuses > 0
    ? `Lists get ${r.optionsAdded.accounts} accounts, ${r.optionsAdded.projects} projects, ${r.optionsAdded.natures} natures, ${r.optionsAdded.statuses} statuses.`
    : '');
type ExportFormat = 'xlsx' | 'json' | 'csv';

export function WorklogImportExportDialog({ open, onClose, filters }: Props) {
  const hasFilters = Boolean(filters && Object.values(filters).some(Boolean));
  const [onlyFiltered, setOnlyFiltered] = useState(true);
  const [mode, setMode] = useState<Mode>('export');
  const [file, setFile] = useState<File | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xlsx');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [importWorklog] = useImportWorklogMutation();
  const [preview, setPreview] = useState<WorklogImportResult | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setError(null);
    setResult(null);
    setPreview(null);
  };

  // Preview runs the whole import on the server and rolls it back, so the counts are exactly what Import will do
  const runImport = async (asPreview: boolean) => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await importWorklog({ file, preview: asPreview }).unwrap();
      if (asPreview) {
        setPreview(r);
      } else {
        setPreview(null);
        setResult(summary(r));
        setFile(null);
        if (fileRef.current) fileRef.current.value = '';
      }
    } catch (err) {
      const e = err as { data?: { error?: string } };
      setError(e?.data?.error || (err instanceof Error ? err.message : 'Import failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ format: exportFormat });
      if (hasFilters && onlyFiltered && filters) {
        for (const [k, v] of Object.entries(filters)) if (v) params.set(k, String(v));
      }
      const res = await fetch(`/api/v1/worklog/data/export?${params}`);
      if (!res.ok) throw new Error('Export failed');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workbook-export.${exportFormat}`;
      a.click();
      URL.revokeObjectURL(url);

      setResult('Export downloaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setError(null);
    setResult(null);
    setPreview(null);
    onClose();
  };

  const getFileTypeLabel = (name: string) => {
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) return 'Excel';
    if (name.endsWith('.json')) return 'JSON';
    if (name.endsWith('.csv')) return 'CSV';
    return 'File';
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TableChartIcon sx={{ color: '#7b1fa2' }} />
          <Typography fontWeight={700}>Worklog Import / Export</Typography>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ mb: 2.5, mt: 1 }}>
          <ToggleButtonGroup
            value={mode}
            exclusive
            onChange={(_, v) => { if (v) { setMode(v); setError(null); setResult(null); } }}
            fullWidth
            size="small"
          >
            <ToggleButton value="export" sx={{ '&.Mui-selected': { bgcolor: '#f3e5f5', color: '#7b1fa2' } }}>
              <FileDownloadIcon sx={{ mr: 0.5 }} fontSize="small" />
              Export
            </ToggleButton>
            <ToggleButton value="import" sx={{ '&.Mui-selected': { bgcolor: '#f3e5f5', color: '#7b1fa2' } }}>
              <FileUploadIcon sx={{ mr: 0.5 }} fontSize="small" />
              Import
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {mode === 'export' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Export format</InputLabel>
              <Select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                label="Export format"
              >
                <MenuItem value="xlsx">Excel (.xlsx) — the workbook layout plus a Lists sheet</MenuItem>
                <MenuItem value="json">JSON (.json)</MenuItem>
                <MenuItem value="csv">CSV (.csv)</MenuItem>
              </Select>
            </FormControl>
            {hasFilters && (
              <FormControlLabel
                control={<Checkbox checked={onlyFiltered} onChange={(e) => setOnlyFiltered(e.target.checked)} />}
                label="Only the entries matching my current filters"
              />
            )}
            <Alert severity="info" sx={{ fontSize: '0.8rem' }}>
              {hasFilters && onlyFiltered ? 'Exports only the filtered entries' : 'Exports all worklog entries'} with the workbook's columns (Status, Month, Week, Achievement included) and the dropdown lists.
            </Alert>
          </Box>
        )}

        {mode === 'import' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box
              sx={{
                border: '2px dashed',
                borderColor: file ? '#7b1fa2' : 'divider',
                borderRadius: 2,
                p: 3,
                textAlign: 'center',
                cursor: 'pointer',
                bgcolor: file ? '#f3e5f5' : 'transparent',
                '&:hover': { borderColor: '#7b1fa2', bgcolor: 'action.hover' },
                transition: 'all 0.2s',
              }}
              onClick={() => fileRef.current?.click()}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.json,.csv"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              {file ? (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                  <DescriptionIcon sx={{ color: '#7b1fa2' }} />
                  <Typography fontWeight={500}>{file.name}</Typography>
                  <Chip label={getFileTypeLabel(file.name)} size="small" sx={{ bgcolor: '#7b1fa2', color: 'white' }} />
                </Box>
              ) : (
                <>
                  <FileUploadIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
                  <Typography color="text.secondary">Click to select a file</Typography>
                  <Typography variant="caption" color="text.disabled">
                    Supports Excel (.xlsx), JSON, CSV
                  </Typography>
                </>
              )}
            </Box>

            <Alert severity="info" sx={{ fontSize: '0.8rem' }}>
              Reads the workbook layout: <strong>Date, Nature of Work, Account, Project/Work, Important Tasks/Features, Tools/Technology/Skills, Remarks, Attachments, Status</strong>
              {' '}(Month and Week are worked out). <strong>Green rows become achievements</strong>, a <strong>Lists</strong> sheet fills the dropdowns, rows already in the Workbook are skipped, and rows without a date are kept.
              Use Export to get the same layout back.
            </Alert>
            {preview && (
              <Alert severity="success" data-testid="import-preview" sx={{ fontSize: '0.85rem' }}>
                <strong>Preview, nothing saved yet.</strong> {summary(preview)}
              </Alert>
            )}
          </Box>
        )}

        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        {result && <Alert severity="success" sx={{ mt: 2 }}>{result}</Alert>}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose}>Close</Button>
        {mode === 'import' ? (
          <>
            <Button onClick={() => runImport(true)} disabled={!file || loading} data-testid="import-preview-btn" sx={{ color: '#7b1fa2' }}>
              Preview
            </Button>
            <Button
              variant="contained"
              onClick={() => runImport(false)}
              disabled={!file || loading}
              data-testid="import-confirm"
              startIcon={loading ? <CircularProgress size={18} /> : <FileUploadIcon />}
              sx={{ bgcolor: '#7b1fa2', '&:hover': { bgcolor: '#6a1b9a' } }}
            >
              Import
            </Button>
          </>
        ) : (
          <Button
            variant="contained"
            onClick={handleExport}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={18} /> : <FileDownloadIcon />}
            sx={{ bgcolor: '#7b1fa2', '&:hover': { bgcolor: '#6a1b9a' } }}
          >
            Export
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
