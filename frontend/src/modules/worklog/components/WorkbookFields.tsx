import { useEffect, useMemo, useRef } from 'react';
import { Autocomplete, Chip, TextField } from '@mui/material';
import { useGetOptionsQuery } from '../store/worklogApi';

// The dropdown lists of the workbook, in the form the fields need. Used by the Workbook page and by the To-Do page, so a
// list edited in one place shows in the other.
export function useWorkbookLists() {
  const { data, isLoading } = useGetOptionsQuery();
  return useMemo(() => {
    const accounts = data?.accounts ?? [];
    const allProjects = [...new Set(accounts.flatMap((a) => a.projects.map((p) => p.value)))];
    return {
      isLoading,
      natures: (data?.natures ?? []).map((o) => o.value),
      statuses: (data?.statuses ?? []).map((o) => o.value),
      accounts: accounts.map((o) => o.value),
      tools: data?.tools ?? [],
      // the projects of one account; with no account (or one that is not on the list) every project is offered
      projectsFor: (account: string | null | undefined) => {
        const a = account ? accounts.find((x) => x.value.toLowerCase() === account.trim().toLowerCase()) : undefined;
        return a ? a.projects.map((p) => p.value) : allProjects;
      },
    };
  }, [data, isLoading]);
}

// Status colours of the original workbook's wording; any other status you add is grey
export function statusColor(status: string | null | undefined): 'success' | 'info' | 'warning' | 'error' | 'default' {
  switch ((status ?? '').trim().toLowerCase()) {
    case 'completed':
      return 'success';
    case 'in progress':
      return 'info';
    case 'pending':
      return 'warning';
    case 'blocked':
      return 'error';
    default:
      return 'default';
  }
}

interface ComboFieldProps {
  label?: string;
  value: string | null;
  options: string[];
  onChange: (value: string | null) => void;
  placeholder?: string;
  helperText?: string;
  variant?: 'outlined' | 'standard';
  autoFocus?: boolean;
  openOnFocus?: boolean;
  onClose?: () => void;
  testId?: string;
  fullWidth?: boolean;
}

// A dropdown that also takes new text: pick from the list or type something new (it is added to the list when saved)
export function ComboField({ label, value, options, onChange, placeholder, helperText, variant = 'outlined', autoFocus, openOnFocus, onClose, testId, fullWidth = true }: ComboFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  // editing a cell: the old text is selected, so typing replaces it
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => root.current?.querySelector('input')?.select(), 80);
    return () => clearTimeout(t);
  }, [autoFocus]);
  return (
    <Autocomplete
      ref={root}
      freeSolo
      autoSelect
      fullWidth={fullWidth}
      size="small"
      options={options}
      value={value ?? null}
      openOnFocus={openOnFocus}
      onClose={(_e, reason) => {
        if (reason === 'escape' || reason === 'blur' || reason === 'selectOption') onClose?.();
      }}
      onChange={(_e, v) => onChange(v ? String(v).trim() || null : null)}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          variant={variant}
          placeholder={placeholder}
          helperText={helperText}
          autoFocus={autoFocus}
          inputProps={{
            ...params.inputProps,
            'data-testid': testId,
            style: { ...params.inputProps.style, fontSize: variant === 'standard' ? '0.8rem' : undefined },
          }}
        />
      )}
    />
  );
}

export const splitTools = (text: string | null | undefined) =>
  (text ?? '').split(/[,;\n]/).map((t) => t.trim()).filter(Boolean);

interface ToolsFieldProps {
  label?: string;
  value: string | null;
  suggestions: string[];
  onChange: (value: string | null) => void; // "Python, QA" as one text
  variant?: 'outlined' | 'standard';
  autoFocus?: boolean;
  testId?: string;
}

// Tools / Technology / Skills: several values as chips, new ones typed freely; stored as comma separated text
export function ToolsField({ label, value, suggestions, onChange, variant = 'outlined', autoFocus, testId }: ToolsFieldProps) {
  return (
    <Autocomplete
      multiple
      freeSolo
      autoSelect
      size="small"
      options={suggestions}
      value={splitTools(value)}
      onChange={(_e, v) => onChange(v.length ? v.map((t) => String(t).trim()).filter(Boolean).join(', ') : null)}
      renderTags={(tags, getTagProps) =>
        tags.map((t, i) => <Chip {...getTagProps({ index: i })} key={`${t}-${i}`} size="small" label={t} sx={{ height: variant === 'standard' ? 20 : undefined }} />)
      }
      renderInput={(params) => (
        <TextField {...params} label={label} variant={variant} autoFocus={autoFocus} placeholder={value ? '' : 'Type and press Enter'} inputProps={{ ...params.inputProps, 'data-testid': testId }} />
      )}
    />
  );
}
