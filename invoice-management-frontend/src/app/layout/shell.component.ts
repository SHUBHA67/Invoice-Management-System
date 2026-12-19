import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

/** The logged-in layout: sidebar on the left, the selected page on the right. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <aside class="sidebar" [class.open]="menuOpen()">
      <div class="brand">
        <i class="bi bi-receipt"></i>
        <span>Invoice Manager</span>
      </div>

      <nav>
        @for (item of navItems; track item.path) {
          <a class="nav-item-link" [routerLink]="item.path" routerLinkActive="active">
            <i class="bi" [class]="item.icon"></i>
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>

      <div class="user-box">
        <div class="fw-semibold text-truncate">{{ auth.user()?.fullName }}</div>
        <div class="small text-white-50 text-truncate">{{ auth.user()?.businessName || auth.user()?.email }}</div>
        <button type="button" class="btn btn-sm btn-outline-light w-100 mt-2" (click)="auth.logout()">
          <i class="bi bi-box-arrow-right me-1"></i> Log out
        </button>
      </div>
    </aside>

    @if (menuOpen()) {
      <div class="sidebar-backdrop" (click)="menuOpen.set(false)"></div>
    }

    <div class="main-area">
      <header class="topbar-mobile">
        <button type="button" class="btn btn-light" aria-label="Open menu" (click)="menuOpen.set(true)">
          <i class="bi bi-list fs-5"></i>
        </button>
        <strong>Invoice Manager</strong>
      </header>

      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly menuOpen = signal(false);

  protected readonly navItems: NavItem[] = [
    { path: '/dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
    { path: '/customers', label: 'Customers', icon: 'bi-people' },
    { path: '/products', label: 'Products', icon: 'bi-box-seam' },
    { path: '/invoices', label: 'Invoices', icon: 'bi-file-earmark-text' },
    { path: '/payments', label: 'Payments', icon: 'bi-cash-coin' },
  ];

  constructor() {
    // close the mobile menu after navigating
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.menuOpen.set(false));
  }
}
