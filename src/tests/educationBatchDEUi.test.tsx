import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { clearToolHandoff, consumeToolHandoff } from '../services/toolHandoffService';
import CitationGeneratorTool from '../tools/education/CitationGeneratorTool';
import ScienceMathTool from '../tools/education/ScienceMathTool';
import TeacherClassroomTool from '../tools/education/TeacherClassroomTool';

function wrapTool(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>{ui}</ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('Education Batches D & E + Citation Handoff UI Fixes', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearToolHandoff();
    vi.restoreAllMocks();
  });

  it('ScienceMathTool rejects blank physics inputs instead of coercing empty strings to 0', () => {
    const tool = getToolBySlug('physics-formula-calculator')!;
    wrapTool(<ScienceMathTool tool={tool} />);

    // Default physics formula 'speed' starts with '100', '20' — clear distance input
    const distanceInput = screen.getByLabelText(/distance \(m\)/i);
    fireEvent.change(distanceInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /calculate/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/enter a valid number for every input/i);
  });

  it('ScienceMathTool renders formatted molar mass breakdown table without raw JSON', () => {
    const tool = getToolBySlug('chemistry-molar-mass-calculator')!;
    wrapTool(<ScienceMathTool tool={tool} />);

    fireEvent.click(screen.getByRole('button', { name: /calculate molar mass/i }));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/18\.0150 g\/mol/i);
    expect(status.textContent).not.toContain('[{"');
    expect(screen.getByRole('columnheader', { name: /element/i })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'H' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'O' })).toBeInTheDocument();
  });

  it('ScienceMathTool Graph Plotter renders valid segmented SVG path and accurate trig/log docs', () => {
    const tool = getToolBySlug('graph-plotter')!;
    wrapTool(<ScienceMathTool tool={tool} />);

    expect(screen.getAllByText(/sin, cos, tan, sqrt/i).length).toBeGreaterThanOrEqual(1);
    const exprInput = screen.getByLabelText(/expression in x/i);
    fireEvent.change(exprInput, { target: { value: '1/x' } });

    const svg = screen.getByRole('img', { name: /function graph/i });
    const curvePath = svg.querySelector('path[stroke="#2563eb"]');
    expect(curvePath).not.toBeNull();
    const d = curvePath?.getAttribute('d') ?? '';
    expect(d).toContain('M');
    expect(d).not.toContain('NaN');
    expect(d).not.toContain('undefined');
  });

  it('TeacherClassroomTool prints via hidden iframe instead of window.open and escapes HTML', () => {
    const openSpy = vi.spyOn(window, 'open');
    const tool = getToolBySlug('question-paper-generator')!;
    wrapTool(<TeacherClassroomTool tool={tool} />);

    const schoolInput = screen.getByLabelText(/school \/ institution/i);
    fireEvent.change(schoolInput, { target: { value: '<img src=x onerror=alert(1)> & Test School' } });

    // MCQ options editor should be visible on default MCQ question
    const optA = screen.getByLabelText(/option a/i);
    fireEvent.change(optA, { target: { value: 'Choice Alpha' } });

    fireEvent.click(screen.getByRole('button', { name: /print student paper/i }));
    expect(openSpy).not.toHaveBeenCalled();

    const frame = document.getElementById('tuttotools-teacher-print-frame') as HTMLIFrameElement | null;
    expect(frame).not.toBeNull();
    expect(frame?.srcdoc).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; Test School');
    expect(frame?.srcdoc).toContain('A) Choice Alpha');
    frame?.remove();
  });

  it('TeacherClassroomTool seating planner prints proper <tr> rows without literal null', () => {
    const tool = getToolBySlug('classroom-seating-planner')!;
    wrapTool(<TeacherClassroomTool tool={tool} />);

    fireEvent.click(screen.getByRole('button', { name: /randomize seating/i }));
    fireEvent.click(screen.getByRole('button', { name: /save & print layout/i }));

    const frame = document.getElementById('tuttotools-teacher-print-frame') as HTMLIFrameElement | null;
    expect(frame).not.toBeNull();
    expect(frame?.srcdoc).toContain('</tr><tr>');
    expect(frame?.srcdoc).toContain('<td>Empty</td>');
    expect(frame?.srcdoc).not.toContain('<td>null</td>');
    frame?.remove();
  });

  it('TeacherClassroomTool supports editing subjects on report cards and previewing lesson plans', () => {
    const reportTool = getToolBySlug('report-card-generator')!;
    const { unmount } = wrapTool(<TeacherClassroomTool tool={reportTool} />);

    fireEvent.change(screen.getByLabelText(/student name/i), { target: { value: 'Riya' } });
    fireEvent.change(screen.getByLabelText(/roll number/i), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/marks obtained/i), { target: { value: '88' } });
    fireEvent.click(screen.getByRole('button', { name: /add student record/i }));

    fireEvent.click(screen.getByRole('button', { name: /edit subjects/i }));
    fireEvent.change(screen.getByLabelText(/add subject name/i), { target: { value: 'Physics' } });
    fireEvent.change(screen.getByLabelText(/^marks$/i), { target: { value: '92' } });
    fireEvent.click(screen.getByRole('button', { name: /add subject marks/i }));

    expect(screen.getByText(/Physics/i)).toBeInTheDocument();
    expect(screen.getByText(/2 subjects/i)).toBeInTheDocument();
    unmount();

    const lessonTool = getToolBySlug('lesson-plan-generator')!;
    wrapTool(<TeacherClassroomTool tool={lessonTool} />);
    fireEvent.change(screen.getByLabelText(/topic/i), { target: { value: 'Photosynthesis' } });
    expect(screen.getByText(/Lesson Plan Preview — Photosynthesis/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /print lesson plan/i })).toBeInTheDocument();
  });

  it('CitationGeneratorTool Send DOCX menu stages a real DOCX handoff payload', async () => {
    const tool = getToolBySlug('citation-generator')!;
    wrapTool(<CitationGeneratorTool tool={tool} />);

    fireEvent.click(screen.getByRole('button', { name: /load sample sources/i }));
    const docxBtn = screen.getByRole('button', { name: /send docx/i });
    fireEvent.click(docxBtn);

    const dest = screen.getByRole('menuitem', { name: /word to pdf/i });
    fireEvent.click(dest);

    await waitFor(() => {
      const staged = consumeToolHandoff('word-images-to-pdf');
      expect(staged).not.toBeNull();
      expect(staged?.file.name).toMatch(/\.docx$/i);
      expect(staged?.file.size).toBeGreaterThan(100);
    });
  });
});
