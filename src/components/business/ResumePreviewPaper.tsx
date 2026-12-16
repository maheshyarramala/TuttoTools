import { Globe, Mail, MapPin, Phone, User } from 'lucide-react';
import {
  ACCENT_PALETTES,
  syncSkillItems,
  type ResumeDocumentData,
  type ResumePhotoShape,
} from '../../services/business/resumeBuilderService';

interface ResumePreviewPaperProps {
  resume: ResumeDocumentData;
}

function PhotoFrame({
  src,
  shape = 'circle',
  sizeClass = 'h-24 w-24',
  borderColor = '#FFFFFF',
}: {
  src?: string;
  shape?: ResumePhotoShape;
  sizeClass?: string;
  borderColor?: string;
}) {
  const radiusClass =
    shape === 'circle' ? 'rounded-full' : shape === 'rounded' ? 'rounded-2xl' : 'rounded-none';

  return (
    <div
      style={{ borderColor }}
      className={`flex shrink-0 items-center justify-center overflow-hidden border-2 bg-slate-100 text-slate-400 shadow-sm ${sizeClass} ${radiusClass}`}
    >
      {src ? (
        <img src={src} alt="Profile" className="h-full w-full object-cover" />
      ) : (
        <User className="h-9 w-9 text-slate-400" aria-hidden="true" />
      )}
    </div>
  );
}

function SkillDots({ level, activeColor }: { level: number; activeColor: string }) {
  const clamped = Math.max(1, Math.min(5, Math.round(level)));
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${clamped} of 5`}>
      {[1, 2, 3, 4, 5].map((dot) => (
        <span
          key={dot}
          style={{ backgroundColor: dot <= clamped ? activeColor : '#CBD5E1' }}
          className="inline-block h-2 w-2 rounded-full"
        />
      ))}
    </span>
  );
}

export function ResumePreviewPaper({ resume }: ResumePreviewPaperProps) {
  const palette = ACCENT_PALETTES[resume.accent] ?? ACCENT_PALETTES.indigo;
  const skillItems = syncSkillItems(resume);
  const validExp = resume.experience.filter((e) => e.role.trim() || e.company.trim());
  const validEdu = resume.education.filter((e) => e.degree.trim() || e.institution.trim());
  const validProjects = resume.projects.filter((p) => p.name.trim() || p.summary.trim());
  const validLangs = (resume.languages ?? []).filter((l) => l.name.trim());
  const validRefs = (resume.references ?? []).filter((r) => r.name.trim());
  const validInterests = (resume.interests ?? []).map((i) => i.trim()).filter(Boolean);

  // 1. BIODATA FORMAL (Classic Indian Resume / Freshers)
  if (resume.template === 'biodata-formal') {
    const details: Array<[string, string]> = [
      ['Name', resume.fullName || 'Your Name'],
      ...(resume.personalDetails?.fatherName
        ? [["Father's Name", resume.personalDetails.fatherName] as [string, string]]
        : []),
      ...(resume.personalDetails?.dateOfBirth
        ? [['Date of Birth', resume.personalDetails.dateOfBirth] as [string, string]]
        : []),
      ...(resume.phone ? [['Mobile No.', resume.phone] as [string, string]] : []),
      ...(resume.email ? [['Email ID', resume.email] as [string, string]] : []),
      ...(resume.location ? [['Address', resume.location] as [string, string]] : []),
    ];

    return (
      <article
        aria-label="Live Resume Preview"
        className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none"
      >
        <h2
          className="text-center text-2xl font-extrabold tracking-widest uppercase"
          style={{ color: palette.hex }}
        >
          RESUME
        </h2>

        {/* Personal Details + Right Passport Photo Box */}
        <section className="mt-4">
          <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
            <span
              className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
              style={{ backgroundColor: palette.hex }}
            >
              Personal Details
            </span>
          </div>
          <div className="mt-3 flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
            <dl className="flex-1 space-y-1.5 text-xs">
              {details.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[115px_1fr] gap-2">
                  <dt className="font-bold text-slate-900">{k}</dt>
                  <dd className="text-slate-700">: {v}</dd>
                </div>
              ))}
            </dl>
            <PhotoFrame
              src={resume.photoDataUrl}
              shape={resume.photoShape ?? 'square'}
              sizeClass="h-28 w-24"
              borderColor={palette.hex}
            />
          </div>
        </section>

        {resume.summary.trim() && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Career Objective
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
          </section>
        )}

        {validEdu.length > 0 && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Education
              </span>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse border border-slate-400 text-center text-xs">
                <thead>
                  <tr style={{ backgroundColor: palette.softHex }}>
                    <th className="border border-slate-400 px-2 py-1.5 font-bold">Qualification</th>
                    <th className="border border-slate-400 px-2 py-1.5 font-bold">Board / University</th>
                    <th className="border border-slate-400 px-2 py-1.5 font-bold">Year</th>
                    <th className="border border-slate-400 px-2 py-1.5 font-bold">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {validEdu.map((ed) => (
                    <tr key={ed.id}>
                      <td className="border border-slate-400 px-2 py-1">{ed.degree}</td>
                      <td className="border border-slate-400 px-2 py-1">{ed.institution}</td>
                      <td className="border border-slate-400 px-2 py-1">{ed.period}</td>
                      <td className="border border-slate-400 px-2 py-1">{ed.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {skillItems.length > 0 && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Skills
              </span>
            </div>
            <ul className="mt-2 grid list-disc grid-cols-2 gap-x-4 gap-y-1 pl-5 text-xs text-slate-800">
              {skillItems.map((sk) => (
                <li key={sk.id}>{sk.name}</li>
              ))}
            </ul>
          </section>
        )}

        {validExp.length > 0 && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Work Experience
              </span>
            </div>
            <div className="mt-2 space-y-2 text-xs">
              {validExp.map((exp) => (
                <div key={exp.id}>
                  <p className="font-bold text-slate-900">
                    {[exp.role, exp.company].filter(Boolean).join(' — ')}
                    {exp.period ? ` (${exp.period})` : ''}
                  </p>
                  <ul className="mt-0.5 list-disc pl-4 text-slate-700">
                    {exp.highlights
                      .map((h) => h.trim())
                      .filter(Boolean)
                      .map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {validLangs.length > 0 && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Languages Known
              </span>
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-1 list-disc pl-5 text-xs text-slate-800">
              {validLangs.map((lang) => (
                <li key={lang.id}>{lang.name}</li>
              ))}
            </ul>
          </section>
        )}

        {resume.declaration?.enabled && (
          <section className="mt-4">
            <div className="border-b-2 pb-0.5" style={{ borderColor: palette.hex }}>
              <span
                className="inline-block px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase"
                style={{ backgroundColor: palette.hex }}
              >
                Declaration
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-700">{resume.declaration.text}</p>
            <div className="mt-5 flex items-end justify-between text-xs text-slate-800">
              <div className="space-y-1">
                <p>Date : {resume.declaration.date || '___________'}</p>
                <p>Place : {resume.declaration.place || '___________'}</p>
              </div>
              <div className="border-t border-slate-600 px-4 pt-1 font-bold">
                {resume.declaration.signatureName || 'Signature'}
              </div>
            </div>
          </section>
        )}
      </article>
    );
  }

  // 2. SWISS TWO-COLUMN MINIMAL
  if (resume.template === 'swiss-two-column') {
    return (
      <article
        aria-label="Live Resume Preview"
        className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none"
      >
        <header className="flex flex-col items-center border-b-2 pb-4 text-center" style={{ borderColor: palette.hex }}>
          {resume.photoDataUrl && (
            <div className="mb-3">
              <PhotoFrame src={resume.photoDataUrl} shape={resume.photoShape ?? 'circle'} sizeClass="h-20 w-20" borderColor={palette.hex} />
            </div>
          )}
          <h2 className="text-2xl font-extrabold tracking-wide text-slate-900 uppercase">
            {resume.fullName || 'YOUR NAME'}
          </h2>
          {resume.headline && (
            <p className="mt-1 text-xs font-semibold tracking-[0.2em] text-slate-500 uppercase">
              {resume.headline}
            </p>
          )}
        </header>

        <div className="mt-5 grid gap-6 sm:grid-cols-12">
          <aside className="space-y-5 border-slate-200 sm:col-span-4 sm:border-r sm:pr-4" style={{ borderColor: palette.hex }}>
            <section>
              <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                Contact
              </h3>
              <ul className="mt-2 space-y-1.5 text-[11px] text-slate-700">
                {resume.email && (
                  <li className="flex items-center gap-1.5 break-all">
                    <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: palette.hex }} />
                    {resume.email}
                  </li>
                )}
                {resume.phone && (
                  <li className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 shrink-0" style={{ color: palette.hex }} />
                    {resume.phone}
                  </li>
                )}
                {resume.location && (
                  <li className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: palette.hex }} />
                    {resume.location}
                  </li>
                )}
                {resume.website && (
                  <li className="flex items-center gap-1.5 break-all">
                    <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: palette.hex }} />
                    {resume.website}
                  </li>
                )}
              </ul>
            </section>

            {skillItems.length > 0 && (
              <section>
                <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                  Skills
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {skillItems.map((sk) => (
                    <li key={sk.id}>{sk.name}</li>
                  ))}
                </ul>
              </section>
            )}

            {validEdu.length > 0 && (
              <section>
                <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                  Education
                </h3>
                <div className="mt-2 space-y-2.5 text-xs">
                  {validEdu.map((ed) => (
                    <div key={ed.id}>
                      <p className="font-bold text-slate-900">{ed.degree}</p>
                      <p className="text-slate-600">{ed.institution}</p>
                      <p className="text-[11px] text-slate-500">{[ed.period, ed.details].filter(Boolean).join(' · ')}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>

          <div className="space-y-5 sm:col-span-8">
            {resume.summary.trim() && (
              <section>
                <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                  Professional Summary
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
              </section>
            )}

            {validExp.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                  Experience
                </h3>
                {validExp.map((exp) => (
                  <div key={exp.id} className="border-b border-slate-100 pb-2.5 last:border-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 uppercase">{exp.role}</p>
                      <span className="text-[11px] font-medium text-slate-500">{exp.period}</span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600">
                      {[exp.company, exp.location].filter(Boolean).join(' | ')}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                      {exp.highlights
                        .map((h) => h.trim())
                        .filter(Boolean)
                        .map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}

            {validProjects.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-bold tracking-wider uppercase" style={{ color: palette.hex }}>
                  Projects
                </h3>
                {validProjects.map((p) => (
                  <div key={p.id}>
                    <p className="text-xs font-bold text-slate-900">{p.name}</p>
                    {p.summary && <p className="text-xs text-slate-700">{p.summary}</p>}
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      </article>
    );
  }

  // 3. SAGE MODERN (Pill section headers + avatar + declaration)
  if (resume.template === 'sage-modern') {
    return (
      <article
        aria-label="Live Resume Preview"
        className="rounded-xl border border-slate-200 bg-[#F8FAF9] p-6 text-slate-900 shadow-sm sm:p-7 print:border-0 print:p-0 print:shadow-none"
      >
        <header className="flex items-center gap-4 border-b border-slate-300 pb-4">
          <PhotoFrame
            src={resume.photoDataUrl}
            shape={resume.photoShape ?? 'circle'}
            sizeClass="h-20 w-20"
            borderColor={palette.softHex}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold uppercase tracking-tight" style={{ color: palette.hex }}>
              {resume.fullName || 'FULL NAME'}
            </h2>
            {resume.headline && (
              <p className="mt-0.5 text-xs font-semibold" style={{ color: palette.hex }}>
                {resume.headline}
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-slate-600">
              {[resume.location, resume.email, resume.phone].filter(Boolean).join('  ·  ')}
            </p>
          </div>
        </header>

        {resume.summary.trim() && (
          <section className="mt-4">
            <div
              className="rounded-lg px-3 py-1 text-xs font-bold tracking-wide uppercase"
              style={{ backgroundColor: palette.softHex, color: palette.hex }}
            >
              Profile Summary
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
          </section>
        )}

        <div className="mt-4 grid gap-5 sm:grid-cols-12">
          <div className="space-y-4 sm:col-span-5">
            {validEdu.length > 0 && (
              <section>
                <div
                  className="rounded-lg px-3 py-1 text-xs font-bold tracking-wide uppercase"
                  style={{ backgroundColor: palette.softHex, color: palette.hex }}
                >
                  Education
                </div>
                <div className="mt-2 space-y-2 text-xs">
                  {validEdu.map((ed) => (
                    <div key={ed.id}>
                      <p className="font-bold text-slate-900">{ed.degree}</p>
                      <p className="text-slate-600">{ed.institution}</p>
                      <p className="text-[11px] text-slate-500">{[ed.period, ed.details].filter(Boolean).join(' · ')}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {skillItems.length > 0 && (
              <section>
                <div
                  className="rounded-lg px-3 py-1 text-xs font-bold tracking-wide uppercase"
                  style={{ backgroundColor: palette.softHex, color: palette.hex }}
                >
                  Skills
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {skillItems.map((sk) => (
                    <li key={sk.id}>{sk.name}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="space-y-4 sm:col-span-7">
            {validExp.length > 0 && (
              <section>
                <div
                  className="rounded-lg px-3 py-1 text-xs font-bold tracking-wide uppercase"
                  style={{ backgroundColor: palette.softHex, color: palette.hex }}
                >
                  Experience
                </div>
                <div className="mt-2 space-y-3 text-xs">
                  {validExp.map((exp) => (
                    <div key={exp.id}>
                      <p className="font-bold text-slate-900">{exp.role}</p>
                      <p className="text-[11px] text-slate-600">
                        {[exp.company, exp.period].filter(Boolean).join(' | ')}
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
                        {exp.highlights
                          .map((h) => h.trim())
                          .filter(Boolean)
                          .map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(validLangs.length > 0 || resume.personalDetails?.strengths || resume.personalDetails?.availability) && (
              <section>
                <div
                  className="rounded-lg px-3 py-1 text-xs font-bold tracking-wide uppercase"
                  style={{ backgroundColor: palette.softHex, color: palette.hex }}
                >
                  Additional Details
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {validLangs.length > 0 && (
                    <li>Languages: {validLangs.map((l) => l.name).join(', ')}</li>
                  )}
                  {resume.personalDetails?.strengths && (
                    <li>Strengths: {resume.personalDetails.strengths}</li>
                  )}
                  {resume.personalDetails?.availability && (
                    <li>Availability: {resume.personalDetails.availability}</li>
                  )}
                </ul>
              </section>
            )}
          </div>
        </div>

        {resume.declaration?.enabled && resume.declaration.text.trim() && (
          <section className="mt-4 border-t border-slate-300 pt-3">
            <h3 className="text-xs font-bold uppercase" style={{ color: palette.hex }}>
              Declaration
            </h3>
            <p className="mt-1 text-xs text-slate-700">{resume.declaration.text}</p>
            <div className="mt-4 flex items-end justify-between text-xs text-slate-800">
              <span>Date: {resume.declaration.date || '___________'}</span>
              <span className="border-t border-slate-500 px-3 pt-1 font-semibold">
                {resume.declaration.signatureName || 'Signature'}
              </span>
            </div>
          </section>
        )}
      </article>
    );
  }

  // 4. CREATIVE SPOTLIGHT (Yellow highlight arch photo + neutral sidebar + dot skills + interests)
  if (resume.template === 'creative-spotlight') {
    const highlightHex = resume.accent === 'indigo' ? '#EAB308' : palette.hex;
    return (
      <article
        aria-label="Live Resume Preview"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm print:border-0 print:shadow-none"
      >
        <div className="grid sm:grid-cols-12">
          {/* Left Neutral Sidebar with Top Yellow/Accent Photo Arch */}
          <aside className="bg-slate-100 px-5 pb-6 sm:col-span-4">
            <div
              className="mx-auto flex w-36 flex-col items-center rounded-b-full pt-5 pb-3 shadow-sm"
              style={{ backgroundColor: highlightHex }}
            >
              <PhotoFrame
                src={resume.photoDataUrl}
                shape="circle"
                sizeClass="h-24 w-24"
                borderColor="#FFFFFF"
              />
            </div>

            <div className="mt-6 space-y-5">
              <section>
                <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Contact</h3>
                <ul className="mt-2 space-y-1.5 text-[11px] text-slate-700">
                  {resume.location && <li>{resume.location}</li>}
                  {resume.phone && <li>{resume.phone}</li>}
                  {resume.email && <li className="break-all">{resume.email}</li>}
                  {resume.website && <li className="break-all">{resume.website}</li>}
                </ul>
              </section>

              {validEdu.length > 0 && (
                <section>
                  <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Education</h3>
                  <div className="mt-2 space-y-2.5 text-xs">
                    {validEdu.map((ed) => (
                      <div key={ed.id}>
                        <p className="font-bold text-slate-900">{ed.degree}</p>
                        <p className="text-[11px] text-slate-600">{ed.institution}</p>
                        <p className="text-[11px] text-slate-500">{ed.period}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {validRefs.length > 0 && (
                <section>
                  <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Reference</h3>
                  <div className="mt-2 space-y-2.5 text-[11px]">
                    {validRefs.map((r) => (
                      <div key={r.id} className="border-l-2 pl-2.5" style={{ borderColor: highlightHex }}>
                        <p className="font-bold text-slate-900">{r.name}</p>
                        <p className="text-slate-600">{r.title}</p>
                        <p className="text-slate-500">{r.phone}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </aside>

          {/* Right Main Content */}
          <div className="space-y-5 p-6 sm:col-span-8">
            <header className="border-b-2 pb-4" style={{ borderColor: highlightHex }}>
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 uppercase">
                {resume.fullName || 'YOUR NAME'}
              </h2>
              {resume.headline && (
                <p className="mt-1 text-xs font-semibold tracking-[0.18em] text-slate-600 uppercase">
                  {resume.headline}
                </p>
              )}
            </header>

            {validExp.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Job Experience</h3>
                {validExp.map((exp) => (
                  <div key={exp.id} className="space-y-1">
                    <p className="text-[11px] font-semibold text-slate-500">{exp.period}</p>
                    <p className="text-xs font-bold text-slate-900">
                      {[exp.role, exp.company].filter(Boolean).join(' · ')}
                    </p>
                    <div className="border-l-2 pl-3 text-xs text-slate-700" style={{ borderColor: highlightHex }}>
                      {exp.highlights
                        .map((h) => h.trim())
                        .filter(Boolean)
                        .map((b, i) => (
                          <p key={i} className="mb-0.5">{b}</p>
                        ))}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {skillItems.length > 0 && (
              <section>
                <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Skills</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {skillItems.map((sk) => (
                    <div key={sk.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800">{sk.name}</span>
                      <SkillDots level={sk.level} activeColor={highlightHex} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {validInterests.length > 0 && (
              <section>
                <h3 className="text-xs font-extrabold tracking-wider text-slate-900 uppercase">Interests</h3>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-700">
                  {validInterests.map((interest) => (
                    <span key={interest} className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: highlightHex }} />
                      {interest}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </article>
    );
  }

  // 5. EXECUTIVE CURVE (Midnight Navy curved sidebar + language circles + dual references)
  if (resume.template === 'executive-curve') {
    return (
      <article
        aria-label="Live Resume Preview"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm print:border-0 print:shadow-none"
      >
        <div className="grid sm:grid-cols-12">
          <div className="p-6 sm:col-span-5">
            <h2 className="text-2xl font-extrabold leading-tight uppercase" style={{ color: palette.hex }}>
              {resume.fullName || 'YOUR NAME'}
            </h2>
            {resume.headline && (
              <p className="mt-1 text-xs font-semibold text-slate-700">{resume.headline}</p>
            )}

            {/* Rounded-top Navy Sidebar Box */}
            <div
              className="mt-5 rounded-t-[48px] rounded-b-xl p-5 text-white"
              style={{ backgroundColor: palette.hex }}
            >
              {resume.summary.trim() && (
                <section>
                  <h3 className="text-xs font-bold tracking-wide">About Me</h3>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-100">{resume.summary}</p>
                </section>
              )}

              <section className="mt-4">
                <h3 className="text-xs font-bold tracking-wide">Contact</h3>
                <ul className="mt-1.5 space-y-1 text-[11px] text-slate-100">
                  {resume.phone && <li>{resume.phone}</li>}
                  {resume.email && <li className="break-all">{resume.email}</li>}
                  {resume.website && <li className="break-all">{resume.website}</li>}
                  {resume.location && <li>{resume.location}</li>}
                </ul>
              </section>

              {skillItems.length > 0 && (
                <section className="mt-4">
                  <h3 className="text-xs font-bold tracking-wide">Skills</h3>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-100">
                    {skillItems.map((sk) => (
                      <li key={sk.id}>{sk.name}</li>
                    ))}
                  </ul>
                </section>
              )}

              {validLangs.length > 0 && (
                <section className="mt-4">
                  <h3 className="text-xs font-bold tracking-wide">Language</h3>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    {validLangs.slice(0, 3).map((lang) => (
                      <div key={lang.id} className="flex flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold">
                          {Math.round(lang.proficiency)}%
                        </div>
                        <span className="mt-1 text-[10px] text-slate-100">{lang.name}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>

          <div className="space-y-4 p-6 pt-0 sm:col-span-7 sm:pt-0">
            {/* Top Curved Navy Photo Header */}
            <div
              className="ml-auto flex w-44 justify-center rounded-bl-[56px] p-5"
              style={{ backgroundColor: palette.hex }}
            >
              <PhotoFrame
                src={resume.photoDataUrl}
                shape={resume.photoShape ?? 'circle'}
                sizeClass="h-24 w-24"
                borderColor="#FFFFFF"
              />
            </div>

            {validExp.length > 0 && (
              <section className="space-y-2.5">
                <h3
                  className="inline-block rounded-full border px-4 py-0.5 text-xs font-bold"
                  style={{ borderColor: palette.hex, color: palette.hex }}
                >
                  Experience
                </h3>
                {validExp.map((exp) => (
                  <div key={exp.id} className="text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        {exp.role} {exp.company ? `· ${exp.company}` : ''}
                      </p>
                      <span className="text-[11px] font-semibold text-slate-500">{exp.period}</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                      {exp.highlights
                        .map((h) => h.trim())
                        .filter(Boolean)
                        .map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}

            {validEdu.length > 0 && (
              <section className="space-y-2">
                <h3
                  className="inline-block rounded-full border px-4 py-0.5 text-xs font-bold"
                  style={{ borderColor: palette.hex, color: palette.hex }}
                >
                  Education
                </h3>
                {validEdu.map((ed) => (
                  <div key={ed.id} className="flex items-baseline justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{ed.institution || ed.degree}</p>
                      <p className="text-[11px] text-slate-600">{ed.degree}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">{ed.period}</span>
                  </div>
                ))}
              </section>
            )}

            {validRefs.length > 0 && (
              <section className="space-y-2">
                <h3
                  className="inline-block rounded-full border px-4 py-0.5 text-xs font-bold"
                  style={{ borderColor: palette.hex, color: palette.hex }}
                >
                  References
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {validRefs.map((r) => (
                    <div key={r.id} className="text-[11px]">
                      <p className="font-bold text-slate-900">{r.name}</p>
                      <p className="text-slate-600">{r.title}</p>
                      {r.phone && <p className="text-slate-500">{r.phone}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </article>
    );
  }

  // 6. CHARCOAL SPLIT (Dark Charcoal geometric split + horizontal skill bars)
  if (resume.template === 'dark-geometric') {
    const barHex = resume.accent === 'charcoal' ? '#EA580C' : palette.hex;
    return (
      <article
        aria-label="Live Resume Preview"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm print:border-0 print:shadow-none"
      >
        {/* Top Charcoal Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 bg-[#262626] px-6 py-5 text-white">
          <div>
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: barHex }}>
              {resume.fullName || 'Your Name'}
            </h2>
            {resume.headline && <p className="mt-0.5 text-xs text-slate-200">{resume.headline}</p>}
          </div>
          <PhotoFrame src={resume.photoDataUrl} shape="circle" sizeClass="h-20 w-20" borderColor="#FFFFFF" />
        </header>

        <div className="grid sm:grid-cols-12">
          <aside className="space-y-5 bg-[#262626] px-5 pb-6 text-white sm:col-span-5">
            {resume.summary.trim() && (
              <section>
                <span className="inline-block rounded-full bg-white px-3 py-0.5 text-[11px] font-bold text-slate-900">
                  Profile
                </span>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-200">{resume.summary}</p>
              </section>
            )}

            {skillItems.length > 0 && (
              <section>
                <span className="inline-block rounded-full bg-white px-3 py-0.5 text-[11px] font-bold text-slate-900">
                  Skills
                </span>
                <div className="mt-2.5 space-y-2">
                  {skillItems.map((sk) => (
                    <div key={sk.id}>
                      <div className="flex justify-between text-[11px]">
                        <span>{sk.name}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full bg-slate-600">
                        <div
                          className="h-full"
                          style={{
                            width: `${(Math.max(1, Math.min(5, sk.level)) / 5) * 100}%`,
                            backgroundColor: barHex,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <span className="inline-block rounded-full bg-white px-3 py-0.5 text-[11px] font-bold text-slate-900">
                Contact
              </span>
              <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
                {resume.location && <li>{resume.location}</li>}
                {resume.phone && <li>{resume.phone}</li>}
                {resume.email && <li className="break-all">{resume.email}</li>}
              </ul>
            </section>
          </aside>

          <div className="space-y-5 p-6 sm:col-span-7">
            {validEdu.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-xs font-extrabold tracking-widest text-slate-800 uppercase">Education</h3>
                {validEdu.map((ed) => (
                  <div key={ed.id} className="grid grid-cols-[80px_1fr] gap-2 text-xs">
                    <span className="font-semibold text-slate-600">{ed.period}</span>
                    <div>
                      <p className="font-bold uppercase" style={{ color: barHex }}>{ed.institution}</p>
                      <p className="text-slate-700">{ed.degree}</p>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {validExp.length > 0 && (
              <section className="space-y-3 border-t border-slate-200 pt-4">
                <h3 className="text-xs font-extrabold tracking-widest text-slate-800 uppercase">Experience</h3>
                {validExp.map((exp) => (
                  <div key={exp.id} className="grid grid-cols-[80px_1fr] gap-2 text-xs">
                    <span className="font-semibold text-slate-600">{exp.period}</span>
                    <div>
                      <p className="font-bold uppercase" style={{ color: barHex }}>
                        {exp.company || exp.role}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-700">{exp.role}</p>
                      {exp.highlights
                        .map((h) => h.trim())
                        .filter(Boolean)
                        .map((b, i) => (
                          <p key={i} className="mt-0.5 text-[11px] text-slate-600">{b}</p>
                        ))}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      </article>
    );
  }

  // 7. BURGUNDY RAIL (Deep maroon sidebar + top tinted name header + timeline dots + 5-dot skills)
  if (resume.template === 'burgundy-timeline') {
    const maroon = palette.hex === '#1D4ED8' ? '#581C24' : palette.hex;
    return (
      <article
        aria-label="Live Resume Preview"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm print:border-0 print:shadow-none"
      >
        <div className="grid sm:grid-cols-12">
          <aside className="flex flex-col items-center gap-5 px-5 py-6 text-white sm:col-span-5" style={{ backgroundColor: maroon }}>
            <PhotoFrame src={resume.photoDataUrl} shape="circle" sizeClass="h-24 w-24" borderColor="#FFFFFF" />

            <section className="w-full">
              <div className="rounded-full bg-white py-1 text-center text-[11px] font-bold tracking-wider uppercase" style={{ color: maroon }}>
                Contact
              </div>
              <ul className="mt-2.5 space-y-1 text-[11px] text-slate-100">
                {resume.phone && <li>{resume.phone}</li>}
                {resume.email && <li className="break-all">{resume.email}</li>}
                {resume.location && <li>{resume.location}</li>}
              </ul>
            </section>

            {validEdu.length > 0 && (
              <section className="w-full">
                <div className="rounded-full bg-white py-1 text-center text-[11px] font-bold tracking-wider uppercase" style={{ color: maroon }}>
                  Education
                </div>
                <div className="mt-2.5 space-y-2 text-[11px]">
                  {validEdu.map((ed) => (
                    <div key={ed.id}>
                      <p className="font-bold text-white">{ed.degree}</p>
                      <p className="text-slate-200">{ed.institution}</p>
                      <p className="text-slate-300">{[ed.period, ed.details].filter(Boolean).join(' · ')}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {validLangs.length > 0 && (
              <section className="w-full">
                <div className="rounded-full bg-white py-1 text-center text-[11px] font-bold tracking-wider uppercase" style={{ color: maroon }}>
                  Language
                </div>
                <div className="mt-2.5 space-y-2 text-[11px]">
                  {validLangs.map((lang) => (
                    <div key={lang.id}>
                      <span>{lang.name}</span>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-white/25">
                        <div className="h-full rounded-full bg-white" style={{ width: `${lang.proficiency}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>

          <div className="space-y-4 sm:col-span-7">
            <header className="px-6 py-6 text-white" style={{ backgroundColor: `${maroon}CC` }}>
              <h2 className="text-2xl font-extrabold tracking-wide uppercase">
                {resume.fullName || 'YOUR NAME'}
              </h2>
              {resume.headline && (
                <p className="mt-0.5 text-xs tracking-[0.18em] uppercase text-white/90">
                  {resume.headline}
                </p>
              )}
            </header>

            <div className="space-y-4 px-6 pb-6">
              {resume.summary.trim() && (
                <section>
                  <div className="inline-block rounded-full px-4 py-0.5 text-[11px] font-bold text-white uppercase" style={{ backgroundColor: maroon }}>
                    About Me
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
                </section>
              )}

              {validExp.length > 0 && (
                <section className="space-y-2.5">
                  <div className="inline-block rounded-full px-4 py-0.5 text-[11px] font-bold text-white uppercase" style={{ backgroundColor: maroon }}>
                    Experience
                  </div>
                  <div className="space-y-3 border-l-2 border-slate-300 pl-4">
                    {validExp.map((exp) => (
                      <div key={exp.id} className="relative text-xs">
                        <span
                          className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: maroon }}
                        />
                        <p className="text-[11px] font-bold text-slate-800">{exp.period}</p>
                        <p className="text-[11px] text-slate-600">{exp.company}</p>
                        <p className="font-bold text-slate-900">{exp.role}</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                          {exp.highlights
                            .map((h) => h.trim())
                            .filter(Boolean)
                            .map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {skillItems.length > 0 && (
                <section>
                  <div className="inline-block rounded-full px-4 py-0.5 text-[11px] font-bold text-white uppercase" style={{ backgroundColor: maroon }}>
                    Skill
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    {skillItems.map((sk) => (
                      <div key={sk.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800">{sk.name}</span>
                        <SkillDots level={sk.level} activeColor={maroon} />
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  // 8. ATS CLASSIC (Default single-column)
  return (
    <article
      aria-label="Live Resume Preview"
      className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none"
    >
      <header className="flex items-start justify-between gap-4 border-b-2 pb-4" style={{ borderColor: '#E2E8F0' }}>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {resume.fullName || 'Your Name'}
          </h2>
          {resume.headline && (
            <p className="mt-0.5 text-sm font-semibold text-slate-600">{resume.headline}</p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {[resume.email, resume.phone, resume.location, resume.website]
              .map((s) => s.trim())
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {resume.photoDataUrl && (
          <PhotoFrame
            src={resume.photoDataUrl}
            shape={resume.photoShape ?? 'rounded'}
            sizeClass="h-20 w-20"
            borderColor={palette.hex}
          />
        )}
      </header>

      {resume.summary.trim() && (
        <section className="mt-4">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Professional Summary
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-700">{resume.summary}</p>
        </section>
      )}

      {skillItems.length > 0 && (
        <section className="mt-4">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Core Skills
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-700">
            {skillItems.map((s) => s.name).join(' · ')}
          </p>
        </section>
      )}

      {validExp.length > 0 && (
        <section className="mt-4 space-y-3">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Experience
          </h3>
          {validExp.map((exp) => (
            <div key={exp.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  {[exp.role, exp.company].filter(Boolean).join(' — ')}
                </p>
                <p className="text-[11px] text-slate-500">
                  {[exp.location, exp.period].filter(Boolean).join(' · ')}
                </p>
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                {exp.highlights
                  .map((h) => h.trim())
                  .filter(Boolean)
                  .map((bullet, bIdx) => (
                    <li key={`${exp.id}-b-${bIdx}`}>{bullet}</li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {validProjects.length > 0 && (
        <section className="mt-4 space-y-2">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Selected Projects
          </h3>
          {validProjects.map((proj) => (
            <div key={proj.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">{proj.name}</p>
                {proj.linkOrStack && (
                  <p className="text-[11px] text-slate-500">{proj.linkOrStack}</p>
                )}
              </div>
              {proj.summary && <p className="mt-0.5 text-xs text-slate-700">{proj.summary}</p>}
            </div>
          ))}
        </section>
      )}

      {validEdu.length > 0 && (
        <section className="mt-4 space-y-2">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Education
          </h3>
          {validEdu.map((ed) => (
            <div key={ed.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">{ed.degree}</p>
                <p className="text-[11px] text-slate-500">{ed.period}</p>
              </div>
              <p className="text-xs text-slate-600">
                {[ed.institution, ed.details].filter(Boolean).join(' · ')}
              </p>
            </div>
          ))}
        </section>
      )}

      {(validLangs.length > 0 || validInterests.length > 0) && (
        <section className="mt-4 space-y-1.5">
          <h3
            className="border-b border-slate-200 pb-1 text-[11px] font-bold tracking-wider uppercase"
            style={{ color: palette.hex }}
          >
            Languages & Interests
          </h3>
          {validLangs.length > 0 && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">Languages:</span>{' '}
              {validLangs.map((l) => l.name).join(' · ')}
            </p>
          )}
          {validInterests.length > 0 && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">Interests:</span> {validInterests.join(' · ')}
            </p>
          )}
        </section>
      )}

      {resume.declaration?.enabled && resume.declaration.text.trim() && (
        <section className="mt-4 border-t border-slate-200 pt-3">
          <p className="text-xs text-slate-700">{resume.declaration.text}</p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-700">
            <span>Date: {resume.declaration.date || '___________'}</span>
            <span className="font-semibold">{resume.declaration.signatureName || 'Signature'}</span>
          </div>
        </section>
      )}
    </article>
  );
}
