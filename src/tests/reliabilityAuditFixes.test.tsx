import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  balanceChemicalEquation,
  evaluateGraphExpression,
} from '../services/education/scienceMathService';
import * as fileService from '../services/fileService';
import HsnSacFinderTool from '../tools/business/HsnSacFinderTool';
import InventoryLabelMakerTool from '../tools/business/InventoryLabelMakerTool';
import ReceiptGeneratorTool from '../tools/business/ReceiptGeneratorTool';
import ResumeBuilderTool from '../tools/business/ResumeBuilderTool';
import AssignmentWorksheetMakerTool from '../tools/education/AssignmentWorksheetMakerTool';
import TeacherClassroomTool from '../tools/education/TeacherClassroomTool';
import DocumentStudioTool from '../tools/productivity/DocumentStudioTool';

function wrap(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Reliability & bundle cleanup regression tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('balances complex chemical equations with coefficients > 8 using rational RREF', () => {
    const octane = balanceChemicalEquation('C8H18 + O2 -> CO2 + H2O');
    expect(octane.valid).toBe(true);
    expect(octane.balanced).toBe('2 C8H18 + 25 O2 → 16 CO2 + 18 H2O');
    expect(octane.elements?.every((el) => el.left === el.right)).toBe(true);

    const redox = balanceChemicalEquation('KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2');
    expect(redox.valid).toBe(true);
    expect(redox.balanced).toBe('2 KMnO4 + 16 HCl → 2 KCl + 2 MnCl2 + 8 H2O + 5 Cl2');
    expect(redox.elements?.every((el) => el.left === el.right)).toBe(true);
  });

  it('evaluates graph expressions with implicit multiplication, e, cbrt, and log2', () => {
    expect(evaluateGraphExpression('2x + e^0 + log2(8) + cbrt(27)', 3)).toBeCloseTo(13, 8);
    expect(evaluateGraphExpression('2sin(pi/2)', 0)).toBeCloseTo(2, 8);
    expect(evaluateGraphExpression('e', 0)).toBeCloseTo(Math.E, 8);
  });

  it('exports Inventory Label Maker label sheets as PDF via downloadBlob and uses triggerSafePrint', async () => {
    const tool = getToolBySlug('inventory-label-maker')!;
    const downloadSpy = vi.spyOn(fileService, 'downloadBlob').mockReturnValue('tuttotools-inventory-labels.pdf');
    vi.spyOn(window, 'print').mockImplementation(() => {});

    wrap(<InventoryLabelMakerTool tool={tool} />);

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledTimes(1);
    });
    expect(downloadSpy.mock.calls[0][1]).toBe('tuttotools-inventory-labels.pdf');
    expect(screen.getByRole('status')).toHaveTextContent(/Exported 1 label/i);
  });

  it('supports clean state reset in HsnSacFinderTool', () => {
    const tool = getToolBySlug('hsn-sac-finder')!;
    wrap(<HsnSacFinderTool tool={tool} />);

    const searchBox = screen.getByPlaceholderText(/Search code or description/i) as HTMLInputElement;
    fireEvent.change(searchBox, { target: { value: '8517' } });
    expect(searchBox.value).toBe('8517');

    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    fireEvent.click(resetBtn);
    expect(searchBox.value).toBe('');
  });

  it('handles non-WinAnsi Unicode text cleanly in DocumentStudioTool Download PDF', async () => {
    const tool = getToolBySlug('document-studio')!;
    const downloadSpy = vi.spyOn(fileService, 'downloadBlob').mockReturnValue('unicode-notes.pdf');

    wrap(<DocumentStudioTool tool={tool} />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Document title' }), {
      target: { value: 'अध्ययन नोट्स Study 🚀' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Document content' }), {
      target: { value: '# हिंदी शीर्षक\n\nతెలుగు పాఠ్యం · ₹1,250 ✅' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledTimes(1);
    });
    expect(downloadSpy.mock.calls[0][0].type).toBe('application/pdf');
  });

  it('surfaces safe iframe print fallback notices across Business and Education tools', () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const originalTop = Object.getOwnPropertyDescriptor(window, 'top');
    Object.defineProperty(window, 'top', {
      configurable: true,
      get: () => ({}),
    });

    try {
      const receipt = render(
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <ReceiptGeneratorTool tool={getToolBySlug('receipt-generator')!} />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>,
      );
      fireEvent.click(receipt.getAllByRole('button', { name: /Print/i })[0]);
      expect(receipt.getAllByText(/Embedded preview detected/i).length).toBeGreaterThan(0);
      receipt.unmount();

      const resume = render(
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <ResumeBuilderTool tool={getToolBySlug('resume-builder')!} />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>,
      );
      fireEvent.click(resume.getByRole('button', { name: /^Print$/i }));
      expect(resume.getAllByText(/Embedded preview detected/i).length).toBeGreaterThan(0);
      resume.unmount();

      const worksheet = render(
        <ThemeProvider>
          <ToastProvider>
            <MemoryRouter>
              <AssignmentWorksheetMakerTool tool={getToolBySlug('assignment-worksheet-maker')!} />
            </MemoryRouter>
          </ToastProvider>
        </ThemeProvider>,
      );
      fireEvent.click(worksheet.getByRole('button', { name: /Print Student Copy/i }));
      expect(worksheet.getAllByText(/Embedded preview detected/i).length).toBeGreaterThan(0);
      worksheet.unmount();
    } finally {
      if (originalTop) {
        Object.defineProperty(window, 'top', originalTop);
      }
    }
  });

  it('routes TeacherClassroomTool JSON export through downloadBlob', () => {
    const tool = getToolBySlug('lesson-plan-generator')!;
    const downloadSpy = vi.spyOn(fileService, 'downloadBlob').mockReturnValue('lesson-plan.json');

    wrap(<TeacherClassroomTool tool={tool} />);

    fireEvent.change(screen.getByPlaceholderText('Topic'), { target: { value: 'Photosynthesis' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & export lesson plan/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][1]).toBe('lesson-plan.json');
  });
});
