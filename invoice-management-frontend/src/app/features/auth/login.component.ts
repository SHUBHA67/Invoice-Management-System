import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage, isInvalid } from '../../core/utils';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="card auth-card shadow-lg">
        <div class="card-body p-4 p-sm-5">
          <div class="brand-mark mb-3"><i class="bi bi-receipt"></i></div>
          <h1 class="h3 fw-bold mb-1">Welcome back</h1>
          <p class="text-secondary mb-4">Log in to manage your invoices.</p>

          @if (error()) {
            <div class="alert alert-danger py-2" role="alert">{{ error() }}</div>
          }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mb-3">
              <label class="form-label" for="email">Email</label>
              <input id="email" type="email" class="form-control" formControlName="email" autocomplete="username"
                [class.is-invalid]="invalid('email')" />
              <div class="invalid-feedback">Enter a valid email address.</div>
            </div>

            <div class="mb-4">
              <label class="form-label" for="password">Password</label>
              <input id="password" type="password" class="form-control" formControlName="password"
                autocomplete="current-password" [class.is-invalid]="invalid('password')" />
              <div class="invalid-feedback">Password is required.</div>
            </div>

            <button type="submit" class="btn btn-primary w-100 py-2" [disabled]="loading()">
              @if (loading()) {
                <span class="spinner-border spinner-border-sm me-2"></span>
              }
              Log in
            </button>
          </form>

          <p class="text-center text-secondary mt-4 mb-0">
            New here? <a routerLink="/register" class="link-plain">Create an account</a>
          </p>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected invalid(name: 'email' | 'password'): boolean {
    return isInvalid(this.form.controls[name]);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigate(['/dashboard']),
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(errorMessage(err, 'Login failed. Please try again.'));
      },
    });
  }
}
