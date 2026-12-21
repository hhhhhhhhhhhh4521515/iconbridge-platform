'use client';

import { PARTNER_MAX_PAGE_FILES } from '@iconbridge/shared/partner';
import { ArrowDown, ArrowUp, FileImage, FileText, Upload, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { api, attempt } from '@/lib/client-api';
import {
  addPages,
  movePage,
  type PartnerFileKind,
  type UploadRefusal,
} from '@/lib/partner-uploads';
import { cta } from '@/lib/ui';
import { usePartner } from './partner-ui';

const DEFAULT_MAX_MB = 5;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** The upload limit of the site (MAX_UPLOAD_SIZE_MB), read once; the API checks it again. */
export function useMaxUploadMb(): number {
  const [maxMb, setMaxMb] = useState(DEFAULT_MAX_MB);
  useEffect(() => {
    let cancelled = false;
    void attempt(api.GET('/api/v1/site-info')).then(({ data }) => {
      if (!cancelled && data) {
        setMaxMb(data.MAX_UPLOAD_SIZE_MB);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return maxMb;
}

/** 240 KB, 1.4 MB, in the reader's language. */
export function formatSize(bytes: number, lang: string): string {
  const mb = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: mb ? 'megabyte' : 'kilobyte',
    maximumFractionDigits: mb ? 1 : 0,
  }).format(mb ? bytes / (1024 * 1024) : Math.max(1, Math.round(bytes / 1024)));
}

export const acceptOf = (kind: PartnerFileKind) =>
  kind === 'CV' ? `application/pdf,${DOCX},.docx` : 'application/pdf,image/jpeg,image/png';

/** The texts of the files refused before sending. */
export function useRefusalText(): (
  kind: PartnerFileKind,
  maxMb: number,
) => (refused: { name: string; reason: UploadRefusal }) => string {
  const t = useTranslations('partner.files');
  return (kind, maxMb) => (refused) =>
    t(`refused.${refused.reason}`, {
      name: refused.name,
      max: maxMb,
      files: PARTNER_MAX_PAGE_FILES,
      formats: kind === 'CV' ? t('formatsCv') : t('formatsScan'),
    });
}

/**
 * Files chosen for one kind, before they are sent: one CV, or the pages of a scan in their
 * order (up to PARTNER_MAX_PAGE_FILES; the API merges them into one PDF). Pages can be moved
 * up and down and removed; files can be dropped on the box or chosen with the button, which
 * works with the keyboard. The checks here are the API's, made early.
 */
export function DocumentPicker({
  kind,
  label,
  multiple,
  files,
  onChange,
  disabled = false,
  maxMb,
}: {
  kind: PartnerFileKind;
  label: string;
  multiple: boolean;
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  maxMb: number;
}) {
  const t = useTranslations('partner.files');
  const { lang } = usePartner();
  const refusalText = useRefusalText()(kind, maxMb);
  const id = useId();
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const formats = kind === 'CV' ? t('formatsCv') : t('formatsScan');
  const choose = (chosen: File[]) => {
    const result = addPages(
      multiple ? files : [],
      multiple ? chosen : chosen.slice(0, 1),
      kind,
      maxMb,
    );
    setRefused(result.refused.map(refusalText));
    if (result.pages.length > 0 || !multiple) {
      onChange(multiple ? result.pages : result.pages.slice(0, 1));
    }
  };
  const move = (index: number, by: -1 | 1) => {
    onChange(movePage(files, index, by));
  };
  return (
    <div data-testid={`picker-${kind}`}>
      <p id={`${id}-label`} className="mb-1 text-sm font-medium">
        {label}
      </p>
      <p id={`${id}-hint`} className="mb-2 text-xs text-muted-foreground">
        {multiple
          ? t('pagesHint', { files: PARTNER_MAX_PAGE_FILES, max: maxMb })
          : `${formats} · ${formatSize(maxMb * 1024 * 1024, lang)}`}
      </p>
      <div
        className={`rounded-xl border border-dashed p-3 transition-colors ${
          over ? 'border-primary bg-muted' : 'border-border'
        }`}
        data-drop={over ? 'over' : undefined}
        data-testid={`picker-drop-${kind}`}
        // Dropping files is a shortcut; the button does the same with the keyboard.
        onDragOver={(event) => {
          if (disabled || !event.dataTransfer.types.includes('Files')) {
            return;
          }
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => {
          setOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (!disabled) {
            choose([...event.dataTransfer.files]);
          }
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={`${id}-input`}
            className={`${cta.outline} cursor-pointer px-3`}
            aria-disabled={disabled}
          >
            <Upload className="size-4" aria-hidden />
            {multiple ? t('addPages') : files.length > 0 ? t('replace') : t('upload')}
          </label>
          <span className="text-xs text-muted-foreground">
            {multiple ? t('orDropMany') : t('orDrop')}
          </span>
          <input
            id={`${id}-input`}
            type="file"
            multiple={multiple}
            accept={acceptOf(kind)}
            className="sr-only"
            aria-describedby={`${id}-hint`}
            aria-label={
              multiple ? t('choosePages', { kind: label }) : t('chooseFile', { kind: label })
            }
            data-testid={`picker-input-${kind}`}
            disabled={disabled}
            onChange={(event) => {
              const chosen = [...(event.target.files ?? [])];
              event.target.value = '';
              choose(chosen);
            }}
          />
        </div>
        {files.length > 0 ? (
          <ol
            className="mt-3 space-y-2"
            aria-label={t('chosenPages', { kind: label })}
            data-testid={`picker-list-${kind}`}
          >
            {files.map((file, index) => (
              <li
                key={`${file.name}-${String(file.size)}-${String(file.lastModified)}-${String(index)}`}
                className="flex items-center gap-2 rounded-lg bg-muted/50 p-2 text-sm"
                data-testid="picked-file"
              >
                {file.type.startsWith('image/') ? (
                  <FileImage className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  {multiple ? (
                    <span className="me-2 font-medium">{t('pageN', { n: index + 1 })}</span>
                  ) : null}
                  <span className="break-all">{file.name}</span>
                  <span className="ms-2 text-xs text-muted-foreground">
                    {formatSize(file.size, lang)}
                  </span>
                </span>
                {multiple ? (
                  <>
                    <button
                      type="button"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-40"
                      aria-label={t('moveUp', { name: file.name })}
                      disabled={disabled || index === 0}
                      onClick={() => {
                        move(index, -1);
                      }}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-40"
                      aria-label={t('moveDown', { name: file.name })}
                      disabled={disabled || index === files.length - 1}
                      onClick={() => {
                        move(index, 1);
                      }}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-40"
                  aria-label={t('remove', { name: file.name })}
                  disabled={disabled}
                  onClick={() => {
                    onChange(files.filter((_, position) => position !== index));
                  }}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {refused.length > 0 ? (
        <ul role="alert" className="mt-2 space-y-1 text-sm font-medium text-destructive">
          {refused.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The progress of one upload, read out as it changes. */
export function UploadProgress({ name, percent }: { name: string; percent: number }) {
  const t = useTranslations('partner.files');
  return (
    <div className="space-y-1" data-testid="upload-progress">
      <p className="text-sm" aria-live="polite">
        {t('progress', { name, percent })}
      </p>
      <progress
        className="h-2 w-full overflow-hidden rounded-full accent-primary"
        max={100}
        value={percent}
        aria-label={name}
      />
    </div>
  );
}
