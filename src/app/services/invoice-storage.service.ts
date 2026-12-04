import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Invoice, SavedInvoice } from '../models/invoice.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class InvoiceStorageService {
  private readonly auth = inject(AuthService);

  private readonly namespace = computed(() => {
    const email = this.auth.user()?.email;
    return email ? `user_${email}` : 'guest';
  });

  readonly savedInvoices = signal<SavedInvoice[]>([]);

  constructor() {
    effect(() => {
      // Automatically reloads saved invoices whenever user logs in/out
      const key = `ib_history_${this.namespace()}`;
      this.savedInvoices.set(this.readJson<SavedInvoice[]>(key, []));
    });
  }

  saveDraft(invoice: Invoice): void {
    try {
      localStorage.setItem(`ib_draft_${this.namespace()}`, JSON.stringify(invoice));
    } catch (err) {
      console.warn('Could not auto-save draft to localStorage:', err);
    }
  }

  loadDraft(): Invoice | null {
    return this.readJson<Invoice | null>(`ib_draft_${this.namespace()}`, null);
  }

  saveInvoice(
    invoice: Invoice,
    totals: { subtotal: number; taxAmount: number; grandTotal: number }
  ): SavedInvoice {
    const current = this.savedInvoices();
    const existingIndex = current.findIndex(
      (item) => item.invoiceNumber.trim().toLowerCase() === invoice.invoiceNumber.trim().toLowerCase()
    );

    const record: SavedInvoice = {
      ...structuredClone(invoice),
      ...totals,
      id: existingIndex >= 0 ? current[existingIndex].id : crypto.randomUUID(),
      updatedAt: new Date().toISOString(),
    };

    const updated =
      existingIndex >= 0
        ? current.map((item, idx) => (idx === existingIndex ? record : item))
        : [record, ...current];

    this.persistHistory(updated);
    return record;
  }

  deleteInvoice(id: string): void {
    const updated = this.savedInvoices().filter((inv) => inv.id !== id);
    this.persistHistory(updated);
  }

  generateNextSlipNumber(): string {
    const numbers = this.savedInvoices()
      .map((inv) => {
        const match = inv.invoiceNumber.match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));

    const highest = numbers.length > 0 ? Math.max(...numbers) : 1000;
    return `SLP-${highest + 1}`;
  }

  private persistHistory(list: SavedInvoice[]): void {
    this.savedInvoices.set(list);
    try {
      localStorage.setItem(`ib_history_${this.namespace()}`, JSON.stringify(list));
    } catch (err) {
      console.warn('Storage quota exceeded when saving invoice history:', err);
    }
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
}