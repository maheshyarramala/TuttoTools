import { CheckCircle2, Copy, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { useToast } from '../hooks/useToast';

interface FormErrors {
  name?: string;
  email?: string;
  topic?: string;
  message?: string;
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Tool Request');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedDraft, setSubmittedDraft] = useState<string | null>(null);
  const { showToast } = useToast();

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!name.trim() || name.trim().length < 2) {
      next.name = 'Please enter your name (at least 2 characters).';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!message.trim() || message.trim().length < 10) {
      next.message = 'Please include a message of at least 10 characters.';
    }
    return next;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const formatted = [
      `Topic: ${topic}`,
      `From: ${name.trim()} <${email.trim()}>`,
      '',
      message.trim(),
    ].join('\n');

    setSubmittedDraft(formatted);
    showToast({
      title: 'Message draft prepared',
      description: 'Copy the formatted message or open your email app to send it.',
      variant: 'success',
    });
  };

  const handleCopyDraft = async () => {
    if (!submittedDraft) return;
    try {
      await navigator.clipboard.writeText(submittedDraft);
      showToast({
        title: 'Copied to clipboard',
        description: 'Your formatted feedback draft is ready to paste.',
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Select and copy the text box manually.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="Contact TuttoTools — Feedback, Bug Reports & Tool Requests"
        description="Suggest a new tool, report a bug, or share feedback with the TuttoTools team."
        canonicalPath="/contact"
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Contact' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        Contact TuttoTools
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
        Have a tool suggestion, accessibility improvement, or bug report? Fill in the form below to
        prepare a structured message. Because TuttoTools runs privately without backend form
        trackers, your message is formatted locally so you can copy it or open it in your email
        client.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#0D172E]/80"
        >
          <div>
            <label
              htmlFor="contact-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Your name
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'contact-name-error' : undefined}
              placeholder="Alex Morgan"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.name && (
              <p id="contact-name-error" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Email address
            </label>
            <input
              id="contact-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'contact-email-error' : undefined}
              placeholder="you@example.com"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.email && (
              <p id="contact-email-error" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact-topic"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3.5 text-sm text-zinc-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="Tool Request">Tool Request</option>
              <option value="Bug Report">Bug Report</option>
              <option value="Privacy & Security">Privacy &amp; Security</option>
              <option value="General Feedback">General Feedback</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Message
            </label>
            <textarea
              id="contact-message"
              rows={5}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'contact-message-error' : undefined}
              placeholder="Tell us what you need or which tool you'd like prioritized..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
            />
            {errors.message && (
              <p
                id="contact-message-error"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Prepare Message
          </button>
        </form>

        <aside className="space-y-5 lg:col-span-5">
          {submittedDraft ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <h2 className="font-display text-base font-bold">Draft Ready</h2>
              </div>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg border border-emerald-200/80 bg-white p-3 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-[#070E1D] dark:text-slate-200">
                {submittedDraft}
              </pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyDraft}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy draft
                </button>
                <a
                  href={`mailto:hello@tuttotools.app?subject=${encodeURIComponent(`[TuttoTools] ${topic}`)}&body=${encodeURIComponent(submittedDraft)}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Open email app
                </a>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 dark:border-slate-800 dark:bg-[#0D172E]/60">
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Direct &amp; Transparent Communication
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                TuttoTools avoids server-side form collectors and tracking scripts. Validating your
                note locally prepares a clean summary you can send via your preferred email client
                or issue tracker.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
