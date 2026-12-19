import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage, isInvalid } from '../../core/utils';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="card auth-card shadow-lg">
        <div class="card-body p-4 p-sm-5">
          <div class="brand-mark mb-3"><i class="bi bi-receipt"></i></div>
          <h1 class="h3 fw-bold mb-1">Create your account</h1>
          <p class="text-secondary mb-4">Start sending professional GST invoices.</p>

          @if (error()) {
            <div class="alert alert-danger py-2" role="alert">{{ error() }}</div>
          }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mb-3">
              <label class="form-label" for="fullName">Full name</label>
              <input id="fullName" class="form-control" formControlName="fullName" autocomplete="name"
                [class.is-invalid]="invalid('fullName')" />
              <div class="invalid-feedback">Full name is required.</div>
            </div>

            <div class="mb-3">
              <label class="form-label" for="businessName">Business name <span class="text-secondary">(optional)</span></label>
              <input id="businessName" class="form-control" formControlName="businessName" autocomplete="organization" />
            </div>

            <div class="mb-3">
              <label class="form-label" for="email">Email</label>
              <input id="email" type="email" class="form-control" formControlName="email" autocomplete="username"
                [class.is-invalid]="invalid('email')" />
              <div class="invalid-feedback">Enter a valid email address.</div>
            </div>

            <div class="mb-4">
              <label class="form-label" for="password">Password</label>
              <input id="password" type="password" class="form-control" formControlName="password"
                autocomplete="new-password" [class.is-invalid]="invalid('password')" />
              <div class="invalid-feedback">Password must be at least 6 characters.</div>
            </div>

            <button type="submit" class="btn btn-primary w-100 py-2" [disabled]="loading()">
              @if (loading()) {
                <span class="spinner-border spinner-border-sm me-2"></span>
              }
              Create account
            </button>
          </form>

          <p class="text-center text-secondary mt-4 mb-0">
            Already registered? <a routerLink="/login" class="link-plain">Log in</a>
          </p>
        </div>
      </div>
    </div>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    businessName: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected invalid(name: 'fullName' | 'email' | 'password'): boolean {
    return isInvalid(this.form.controls[name]);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigate(['/dashboard']),
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(errorMessage(err, 'Registration failed. Please try again.'));
      },
    });
  }
}
