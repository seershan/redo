import {
  Component,
  ElementRef,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe, CurrencyPipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  Invoice,
  InvoiceFormGroup,
  LineItemFormGroup,
  SavedInvoice,
} from '../../models/invoice.model';
import { dueDateAfterIssueDateValidator } from '../../validators/date-range.validator';
import { InvoicePreview } from '../invoice-preview/invoice-preview';
import { AuthService } from '../../services/auth.service';
import { InvoiceStorageService } from '../../services/invoice-storage.service';
import { PdfExportService } from '../../services/pdf-export.service';

@Component({
  selector: 'app-invoice-editor',
  imports: [ReactiveFormsModule, InvoicePreview, DatePipe, CurrencyPipe],
  templateUrl: './invoice-editor.html',
  styleUrl: './invoice-editor.css',
})
export class InvoiceEditor {
  private readonly fb = inject(NonNullableFormBuilder);
  readonly auth = inject(AuthService);
  readonly storage = inject(InvoiceStorageService);
  private readonly pdfExport = inject(PdfExportService);

  @ViewChild('googleBtnHost') googleBtnHost?: ElementRef<HTMLDivElement>;
  @ViewChild('previewContainer') previewContainer?: ElementRef<HTMLElement>;
  @ViewChild('fullPreviewContainer') fullPreviewContainer?: ElementRef<HTMLElement>;

  readonly savedSuccess = signal(false);
  readonly logoError = signal('');
  readonly lastAutoSaved = signal<string>('');
  readonly showHistoryDrawer = signal(false);
  readonly showFullPreview = signal(false);
  readonly showAuthModal = signal(false);
  readonly authMode = signal<'login' | 'signup'>('login');
  readonly fullPreviewInvoice = signal<Invoice | null>(null);
  readonly isExportingPdf = signal(false);

  readonly authForm = this.fb.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
  });

  readonly invoiceForm: InvoiceFormGroup = this.fb.group(
    {
      company: this.fb.group({
        name: ['', [Validators.required, Validators.minLength(2)]],
        email: ['', Validators.email],
        address: [''],
        taxId: [''],
        logo: [''],
      }),
      invoiceNumber: ['SLP-1001', Validators.required],
      clientName: ['', [Validators.required, Validators.minLength(2)]],
      clientEmail: ['', [Validators.required, Validators.email]],
      issueDate: [this.todayISO(), Validators.required],
      dueDate: [this.todayISO(), Validators.required],
      taxRate: [18, [Validators.required, Validators.min(0), Validators.max(100)]],
      items: this.fb.array<LineItemFormGroup>([this.createLineItem()]),
    },
    { validators: [dueDateAfterIssueDateValidator] }
  );

  readonly formValue = toSignal(
    this.invoiceForm.valueChanges.pipe(map(() => this.invoiceForm.getRawValue())),
    { initialValue: this.invoiceForm.getRawValue() }
  );

  readonly subtotal = computed(() =>
    this.formValue().items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );

  readonly taxAmount = computed(() => this.subtotal() * (this.formValue().taxRate / 100));

  readonly grandTotal = computed(() => this.subtotal() + this.taxAmount());

  readonly activePreviewInvoice = computed<Invoice>(
    () => this.fullPreviewInvoice() ?? this.formValue()
  );

  readonly activePreviewSubtotal = computed(() =>
    this.activePreviewInvoice().items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    )
  );

  readonly activePreviewTax = computed(
    () => this.activePreviewSubtotal() * (this.activePreviewInvoice().taxRate / 100)
  );

  readonly activePreviewTotal = computed(
    () => this.activePreviewSubtotal() + this.activePreviewTax()
  );

  constructor() {
    effect(() => {
      this.auth.user();
      untracked(() => {
        const draft = this.storage.loadDraft();
        if (draft) {
          this.hydrateForm(draft);
        } else {
          this.invoiceForm.controls.invoiceNumber.setValue(
            this.storage.generateNextSlipNumber()
          );
        }
      });
    });

    effect(() => {
      const current = this.formValue();
      untracked(() => {
        this.storage.saveDraft(current);
        this.lastAutoSaved.set(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      });
    });
  }

  get companyControls() {
    return this.invoiceForm.controls.company.controls;
  }

  get items(): InvoiceFormGroup['controls']['items'] {
    return this.invoiceForm.controls.items;
  }

  async downloadPdf(): Promise<void> {
    if (this.isExportingPdf()) return;

    const container = this.showFullPreview()
      ? this.fullPreviewContainer?.nativeElement
      : this.previewContainer?.nativeElement;

    const sheet = container?.querySelector('.invoice-sheet') as HTMLElement | null;
    if (!sheet) return;

    this.isExportingPdf.set(true);
    try {
      const slipNum = this.activePreviewInvoice().invoiceNumber.trim() || 'invoice';
      const safeFilename = slipNum.replace(/[^a-zA-Z0-9-_]/g, '_');
      await this.pdfExport.exportElementToPdf(sheet, safeFilename);
    } finally {
      this.isExportingPdf.set(false);
    }
  }

  generateNewSlip(): void {
    const currentCompany = this.invoiceForm.controls.company.getRawValue();
    this.items.clear();
    this.items.push(this.createLineItem());

    this.invoiceForm.reset({
      company: currentCompany,
      invoiceNumber: this.storage.generateNextSlipNumber(),
      clientName: '',
      clientEmail: '',
      issueDate: this.todayISO(),
      dueDate: this.todayISO(),
      taxRate: 18,
    });
    this.savedSuccess.set(false);
  }

  loadSavedInvoice(saved: SavedInvoice): void {
    this.hydrateForm(saved);
    this.showHistoryDrawer.set(false);
    this.savedSuccess.set(false);
  }

  openFullPreview(invoice?: Invoice): void {
    this.fullPreviewInvoice.set(invoice ?? null);
    this.showFullPreview.set(true);
  }

  closeFullPreview(): void {
    this.showFullPreview.set(false);
    this.fullPreviewInvoice.set(null);
  }

  openAuthModal(mode: 'login' | 'signup'): void {
    this.authMode.set(mode);
    this.authForm.reset();
    this.showAuthModal.set(true);

    setTimeout(() => {
      if (this.googleBtnHost?.nativeElement) {
        this.auth.renderGoogleButton(this.googleBtnHost.nativeElement, () => {
          this.showAuthModal.set(false);
        });
      }
    });
  }

  submitGoogleAuth(): void {
    if (this.authForm.invalid) {
      this.authForm.markAllAsTouched();
      return;
    }

    const { name, email } = this.authForm.getRawValue();
    this.auth.signInWithGoogleAccount(name, email);
    this.showAuthModal.set(false);
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.logoError.set('Please select a valid image file (PNG, JPG, SVG, or WebP).');
      input.value = '';
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      this.logoError.set('Logo must be smaller than 1.5 MB for localStorage persistence.');
      input.value = '';
      return;
    }

    this.logoError.set('');
    const reader = new FileReader();
    reader.onload = () => {
      this.companyControls.logo.setValue(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  removeLogo(fileInput: HTMLInputElement): void {
    this.companyControls.logo.setValue('');
    this.logoError.set('');
    fileInput.value = '';
  }

  createLineItem(item?: { description: string; quantity: number; unitPrice: number }): LineItemFormGroup {
    return this.fb.group({
      description: [item?.description ?? '', Validators.required],
      quantity: [item?.quantity ?? 1, [Validators.required, Validators.min(1)]],
      unitPrice: [item?.unitPrice ?? 0, [Validators.required, Validators.min(0)]],
    });
  }

  addItem(): void {
    this.items.push(this.createLineItem());
  }

  removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
    }
  }

  onSubmit(): void {
    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      this.savedSuccess.set(false);
      return;
    }

    this.storage.saveInvoice(this.invoiceForm.getRawValue(), {
      subtotal: this.subtotal(),
      taxAmount: this.taxAmount(),
      grandTotal: this.grandTotal(),
    });

    this.savedSuccess.set(true);
  }

  private hydrateForm(data: Invoice): void {
    this.items.clear({ emitEvent: false });
    const rows = data.items?.length ? data.items : [{ description: '', quantity: 1, unitPrice: 0 }];
    for (const row of rows) {
      this.items.push(this.createLineItem(row), { emitEvent: false });
    }
    this.invoiceForm.patchValue(data);
  }

  private todayISO(): string {
    return new Date().toISOString().split('T')[0];
  }
}