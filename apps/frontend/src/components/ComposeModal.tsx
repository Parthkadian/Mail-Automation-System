'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Upload,
  FileText,
  Send,
  Clock,
  Users,
  Zap,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import Papa from 'papaparse';
import { useSession } from 'next-auth/react';
import { apiClient, SenderRecord } from '@/lib/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

interface ParsedRecipientStats {
  valid: string[];
  invalid: string[];
  duplicatesRemoved: number;
}

function validateAndDeduplicate(tokens: string[]): ParsedRecipientStats {
  const validSet = new Set<string>();
  const invalid: string[] = [];
  let duplicatesRemoved = 0;

  for (const raw of tokens) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (/^(email|emails|e-mail|recipient|recipients|address)$/i.test(trimmed)) {
      continue;
    }

    const normalized = trimmed.toLowerCase();
    if (EMAIL_REGEX.test(normalized)) {
      if (validSet.has(normalized)) {
        duplicatesRemoved++;
      } else {
        validSet.add(normalized);
      }
    } else {
      invalid.push(trimmed);
    }
  }

  return {
    valid: Array.from(validSet),
    invalid,
    duplicatesRemoved,
  };
}

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (summaryMessage?: string) => void;
  senders: SenderRecord[];
}

export default function ComposeModal({
  isOpen,
  onClose,
  onSuccess,
  senders,
}: ComposeModalProps) {
  const { data: session } = useSession();

  const [campaignName, setCampaignName] = useState('');
  const [recipientsInput, setRecipientsInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedTokens, setUploadedTokens] = useState<string[] | null>(null);

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [delayMs, setDelayMs] = useState(1000);

  const [multiSenderMode, setMultiSenderMode] = useState<'round-robin' | 'single-sender'>(
    'round-robin'
  );
  const [selectedSenderId, setSelectedSenderId] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date(Date.now() + 60 * 1000);
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setScheduledAt(now.toISOString().slice(0, 16));

    if (senders.length > 0 && !selectedSenderId) {
      setSelectedSenderId(senders[0].id);
    }
  }, [isOpen, senders, selectedSenderId]);

  const recipientStats = useMemo<ParsedRecipientStats>(() => {
    if (uploadedTokens !== null) {
      return validateAndDeduplicate(uploadedTokens);
    }
    const manualTokens = recipientsInput.split(/[\n,;]+/);
    return validateAndDeduplicate(manualTokens);
  }, [recipientsInput, uploadedTokens]);

  const handleManualTextChange = (text: string) => {
    setUploadedFileName(null);
    setUploadedTokens(null);
    setRecipientsInput(text);
    setErrorMsg(null);
  };

  const handleFileUpload = (file: File) => {
    if (!file) return;
    setErrorMsg(null);
    setUploadedFileName(file.name);

    const ext = file.name.split('.').pop()?.toLowerCase();

    if (ext === 'csv') {
      Papa.parse<Record<string, string> | string[]>(file, {
        skipEmptyLines: true,
        complete: (results) => {
          const extracted: string[] = [];
          for (const row of results.data) {
            if (Array.isArray(row)) {
              for (const cell of row) {
                if (typeof cell === 'string' && cell.trim()) {
                  if (cell.includes('@') || row.length === 1) {
                    extracted.push(cell.trim());
                  }
                }
              }
            } else if (row && typeof row === 'object') {
              const emailKey = Object.keys(row).find((k) =>
                /^(email|e-mail|recipient|to|address)$/i.test(k.trim())
              );
              if (emailKey && row[emailKey]) {
                extracted.push(String(row[emailKey]).trim());
              } else {
                const emailLikeCell = Object.values(row).find(
                  (v) => typeof v === 'string' && v.includes('@')
                );
                if (emailLikeCell) {
                  extracted.push(emailLikeCell.trim());
                } else {
                  const firstVal = Object.values(row).find((v) => typeof v === 'string' && v.trim());
                  if (firstVal) extracted.push(firstVal.trim());
                }
              }
            }
          }

          const stats = validateAndDeduplicate(extracted);
          setUploadedTokens(extracted);
          setRecipientsInput(stats.valid.join('\n'));
          if (stats.valid.length === 0) {
            setErrorMsg(`No valid email addresses found in ${file.name}.`);
          }
        },
        error: (err) => {
          setErrorMsg(`Failed to parse CSV file: ${err.message}`);
        },
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = (e.target?.result as string) || '';
      const tokens = content.split(/[\r\n,;]+/).map((t) => t.trim()).filter(Boolean);
      const stats = validateAndDeduplicate(tokens);
      setUploadedTokens(tokens);
      setRecipientsInput(stats.valid.join('\n'));
      if (stats.valid.length === 0) {
        setErrorMsg(`No valid email addresses found in ${file.name}.`);
      }
    };
    reader.onerror = () => {
      setErrorMsg(`Could not read file ${file.name}.`);
    };
    reader.readAsText(file);
  };

  const resetForm = () => {
    setCampaignName('');
    setRecipientsInput('');
    setUploadedFileName(null);
    setUploadedTokens(null);
    setSubject('');
    setBody('');
    setDelayMs(1000);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (recipientStats.valid.length === 0) {
      setErrorMsg('Please provide at least one valid recipient email address.');
      return;
    }
    if (!subject.trim()) {
      setErrorMsg('Subject line is required.');
      return;
    }
    if (!body.trim()) {
      setErrorMsg('Email body content is required.');
      return;
    }
    if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
      setErrorMsg('Please choose a valid schedule date and time.');
      return;
    }
    if (multiSenderMode === 'single-sender' && !selectedSenderId) {
      setErrorMsg('Please select a sender account.');
      return;
    }

    setIsSubmitting(true);

    try {
      const scheduledIsoDate = new Date(scheduledAt).toISOString();
      const allSubmittedRecipients = [...recipientStats.valid, ...recipientStats.invalid];

      const response = await apiClient.post('/emails/schedule', {
        campaignName: campaignName.trim() || undefined,
        recipients: allSubmittedRecipients,
        subject: subject.trim(),
        body,
        scheduledAt: scheduledIsoDate,
        multiSenderMode,
        senderId: multiSenderMode === 'single-sender' ? selectedSenderId : undefined,
        senderIds: senders.map((s) => s.id),
        delayBetweenEmailsMs: delayMs,
        createdByEmail: session?.user?.email || undefined,
      });

      const msg = response.data?.message || `Scheduled ${recipientStats.valid.length} email(s).`;
      resetForm();
      onSuccess(msg);
      onClose();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setErrorMsg(apiErr.response?.data?.error || apiErr.message || 'Failed to schedule campaign.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden border border-slate-200 shadow-2xl flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-violet-50/70 to-emerald-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-600 text-white flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Schedule Email Campaign</h2>
              <p className="text-[11px] text-slate-500">
                Upload CSV/TXT recipients and dispatch with atomic rate limits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1.5">
              Campaign Name <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder="e.g. Q1 Enterprise Product Announcement"
              className="w-full enterprise-input rounded-xl px-3.5 py-2.5 text-xs"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Recipients (CSV / TXT Upload or Manual Entry)
              </label>
              <div className="flex items-center gap-2">
                {recipientStats.valid.length > 0 && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {recipientStats.valid.length} Valid
                  </span>
                )}
                {recipientStats.invalid.length > 0 && (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                    {recipientStats.invalid.length} Invalid
                  </span>
                )}
                {recipientStats.duplicatesRemoved > 0 && (
                  <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                    {recipientStats.duplicatesRemoved} Dupes Removed
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="border-2 border-dashed border-violet-200 hover:border-violet-400 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer bg-violet-50/40 transition-colors text-center">
                <Upload className="w-5 h-5 text-violet-600 mb-2" />
                <span className="text-xs font-semibold text-slate-800 truncate max-w-full">
                  {uploadedFileName || 'Upload .CSV or .TXT File'}
                </span>
                <span className="text-[10px] text-slate-500 mt-1">
                  Automatically validates &amp; deduplicates emails
                </span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />
              </label>

              <textarea
                rows={4}
                value={recipientsInput}
                onChange={(e) => handleManualTextChange(e.target.value)}
                placeholder="Enter emails separated by commas, semicolons, or newlines..."
                className="w-full enterprise-input rounded-2xl p-3 text-xs resize-none"
              />
            </div>

            {recipientStats.invalid.length > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    {recipientStats.invalid.length} invalid address(es) will be skipped:{' '}
                  </span>
                  <span className="font-mono text-amber-700">
                    {recipientStats.invalid.slice(0, 5).join(', ')}
                    {recipientStats.invalid.length > 5
                      ? ` (+${recipientStats.invalid.length - 5} more)`
                      : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 bg-slate-50/90 p-4 rounded-2xl border border-slate-200/80">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-violet-600" />
              <span>Sender Distribution Strategy</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMultiSenderMode('round-robin')}
                className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all ${
                  multiSenderMode === 'round-robin'
                    ? 'bg-violet-50 border-violet-300 text-violet-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Zap className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold">Round-Robin Multi-Sender</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Distributes across {senders.length} sender(s) to maximize hourly throughput
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMultiSenderMode('single-sender')}
                className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all ${
                  multiSenderMode === 'single-sender'
                    ? 'bg-violet-50 border-violet-300 text-violet-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold">Single Dedicated Sender</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Dispatches all campaign emails from one selected sender account
                  </div>
                </div>
              </button>
            </div>

            {multiSenderMode === 'single-sender' && senders.length > 0 && (
              <div>
                <label className="text-[11px] text-slate-600 mb-1 block font-medium">
                  Select Sender Account
                </label>
                <select
                  value={selectedSenderId}
                  onChange={(e) => setSelectedSenderId(e.target.value)}
                  className="w-full enterprise-input rounded-xl px-3 py-2 text-xs"
                >
                  {senders.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.email})
                      {s.hourlyQuota
                        ? ` — ${s.hourlyQuota.remaining}/${s.hourlyQuota.hourlyLimit} remaining this hr`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Start Date &amp; Time</span>
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full enterprise-input rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Stagger Delay Between Emails (ms)
              </label>
              <input
                type="number"
                min={0}
                max={3600000}
                step={100}
                value={delayMs}
                onChange={(e) => setDelayMs(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="w-full enterprise-input rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1.5">Subject Line</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Important update regarding your account"
              className="w-full enterprise-input rounded-xl px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1.5">
              Email Body (HTML or Plain Text)
            </label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="<p>Hello,</p><p>Your scheduled campaign message goes here...</p>"
              className="w-full enterprise-input rounded-xl p-3.5 text-xs font-mono resize-none"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || recipientStats.valid.length === 0}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 transition-all shadow-soft"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Scheduling...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Schedule Campaign ({recipientStats.valid.length})</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
