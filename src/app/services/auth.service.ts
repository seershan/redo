import { Injectable, NgZone, inject, signal } from '@angular/core';
import { UserProfile } from '../models/invoice.model';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, unknown>
          ) => void;
          prompt: () => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly ngZone = inject(NgZone);

  // Paste your Google Cloud OAuth 2.0 Web Client ID here:
  readonly GOOGLE_CLIENT_ID = '650788459194-ga7e87l5rp5tfhigike941fs3detgsme.apps.googleusercontent.com';

  private readonly AUTH_KEY = 'ib_google_user_v1';
  private initialized = false;
  private onLoginCallback?: () => void;

  readonly user = signal<UserProfile | null>(this.loadStoredUser());

  get isConfigured(): boolean {
    return (
      Boolean(this.GOOGLE_CLIENT_ID) &&
      !this.GOOGLE_CLIENT_ID.startsWith('YOUR_CLIENT_ID_HERE')
    );
  }

  initGoogleAuth(onSuccess?: () => void): void {
    if (onSuccess) {
      this.onLoginCallback = onSuccess;
    }
    if (!this.isConfigured) return;

    this.waitForGoogleScript(() => {
      if (!this.initialized) {
        window.google!.accounts.id.initialize({
          client_id: this.GOOGLE_CLIENT_ID,
          use_fedcm_for_prompt: true,
          callback: (response) => {
            this.ngZone.run(() => {
              const profile = this.decodeJwtProfile(response.credential);
              if (profile) {
                this.setUser(profile);
                this.onLoginCallback?.();
              }
            });
          },
        });
        this.initialized = true;
      }

      if (!this.user()) {
        window.google!.accounts.id.prompt();
      }
    });
  }

  renderGoogleButton(container: HTMLElement, onSuccess?: () => void): void {
    if (!this.isConfigured) return;
    this.initGoogleAuth(onSuccess);

    this.waitForGoogleScript(() => {
      container.innerHTML = '';
      window.google!.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        width: 310,
        text: 'continue_with',
        logo_alignment: 'left',
      });
    });
  }

  signOut(): void {
    localStorage.removeItem(this.AUTH_KEY);
    this.user.set(null);
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  }

  private waitForGoogleScript(ready: () => void, attempts = 0): void {
    if (window.google?.accounts?.id) {
      ready();
      return;
    }
    if (attempts < 30) {
      setTimeout(() => this.waitForGoogleScript(ready, attempts + 1), 150);
    }
  }

  private setUser(profile: UserProfile): void {
    localStorage.setItem(this.AUTH_KEY, JSON.stringify(profile));
    this.user.set(profile);
  }

  private loadStoredUser(): UserProfile | null {
    try {
      const raw = localStorage.getItem(this.AUTH_KEY);
      return raw ? (JSON.parse(raw) as UserProfile) : null;
    } catch {
      return null;
    }
  }

  private decodeJwtProfile(token: string): UserProfile | null {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const payload = JSON.parse(new TextDecoder().decode(bytes));

      return {
        id: payload.sub,
        name: payload.name || payload.email.split('@')[0],
        email: payload.email.toLowerCase(),
        picture: payload.picture || '',
      };
    } catch {
      return null;
    }
  }
}