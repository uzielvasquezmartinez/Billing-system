/**
 * Controlador de Navegación, Enrutador Modular y RBAC
 * Separa estrictamente rutas públicas (#login, #forgot) y privadas (#factura-nueva, #catalogo, #auditoria).
 * Aplica permisos según user.role (ADMIN_ACADEMICO, FACTURADOR, AUDITOR).
 */

import { session, formatRoleLabel } from '../auth/session.js';
import { viewLoader } from './view-loader.js';

export const PUBLIC_ROUTES = Object.freeze(['login', 'forgot']);
export const PRIVATE_ROUTES = Object.freeze(['factura-nueva', 'catalogo', 'auditoria']);

export function canAccessRoute(route, role) {
  const normalizedRole = String(role || '').trim().toUpperCase();
  if (route === 'catalogo') {
    return true;
  }
  if (route === 'factura-nueva') {
    return normalizedRole !== 'AUDITOR';
  }
  if (route === 'auditoria') {
    return normalizedRole === 'ADMIN_ACADEMICO' || normalizedRole === 'AUDITOR';
  }
  return false;
}

export function getDefaultRouteForRole(role) {
  const normalizedRole = String(role || '').trim().toUpperCase();
  return normalizedRole === 'AUDITOR' ? 'catalogo' : 'factura-nueva';
}

export class NavbarController {
  constructor(viewCallbacks = {}) {
    this.viewCallbacks = viewCallbacks;
    this.publicRoutes = viewCallbacks.publicRoutes || PUBLIC_ROUTES;
    this.privateRoutes = viewCallbacks.privateRoutes || PRIVATE_ROUTES;

    this.mainHeader = document.getElementById('appHeader');
    this.mainContent = document.getElementById('mainContent');
    this.viewContainer = document.getElementById('viewContainer');
    this.loginContainer = document.getElementById('loginContainer');

    this.currentView = null;
    this.navbarMounted = false;
    this.navSeq = 0;
  }

  normalizeRoute(rawHash) {
    return String(rawHash || '')
      .replace(/^#/, '')
      .split('?')[0]
      .trim()
      .toLowerCase();
  }

  hidePrivateShell() {
    if (this.mainHeader) this.mainHeader.style.display = 'none';
    if (this.mainContent) this.mainContent.style.display = 'none';
    if (this.viewContainer) this.viewContainer.replaceChildren();
  }

  async ensureNavbarMounted() {
    if (this.navbarMounted) return;

    await viewLoader.renderInto('navbar', this.mainHeader);

    this.navCapsule = document.getElementById('mainNavCapsule');
    this.navLinks = document.querySelectorAll('.nav-module-btn');
    this.logoutBtn = document.getElementById('navbarLogoutBtn');
    this.userBadge = document.getElementById('navbarUserEmail');
    this.userRoleBadge = document.getElementById('navbarUserRole');
    this.modalUserEmail = document.getElementById('modalUserEmail');
    this.modalUserRole = document.getElementById('modalUserRole');
    this.logoutModal = document.getElementById('logoutModal');
    this.cancelLogoutBtn = document.getElementById('cancelLogoutBtn');
    this.confirmLogoutBtn = document.getElementById('confirmLogoutBtn');
    this.brandLink = document.querySelector('.header-brand');

    this.bindNavbarEvents();
    this.navbarMounted = true;
  }

  async init() {
    this.hidePrivateShell();
    this.bindGlobalRouterEvents();

    const requested = this.normalizeRoute(window.location.hash);
    if (!requested) {
      const initialView = session.isAuthenticated()
        ? getDefaultRouteForRole(session.getRole())
        : 'login';
      await this.switchView(initialView, true);
      return;
    }

    await this.switchView(requested, true);
  }

  bindGlobalRouterEvents() {
    window.addEventListener('hashchange', async () => {
      const requested = this.normalizeRoute(window.location.hash);
      const targetView =
        requested ||
        (session.isAuthenticated() ? getDefaultRouteForRole(session.getRole()) : 'login');
      if (targetView !== this.currentView) {
        await this.switchView(targetView, false);
      }
    });
  }

  bindNavbarEvents() {
    this.brandLink?.addEventListener('click', async (e) => {
      e.preventDefault();
      const target = getDefaultRouteForRole(session.getRole());
      if (target !== this.currentView) {
        await this.switchView(target, true);
      }
    });

    this.navLinks?.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const targetView = e.currentTarget.getAttribute('data-view');
        if (targetView && targetView !== this.currentView) {
          await this.switchView(targetView, true);
        }
      });
    });

    if (this.logoutBtn && this.logoutModal) {
      this.logoutBtn.addEventListener('click', () => {
        this.updateUserBadge();
        if (typeof this.logoutModal.showModal === 'function') {
          this.logoutModal.showModal();
        } else if (window.confirm('¿Deseas cerrar tu sesión?')) {
          session.logout(false);
          this.switchView('login', true);
        }
      });
    }

    if (this.cancelLogoutBtn && this.logoutModal) {
      this.cancelLogoutBtn.addEventListener('click', () => {
        this.logoutModal.close();
      });
    }

    if (this.confirmLogoutBtn && this.logoutModal) {
      this.confirmLogoutBtn.addEventListener('click', async () => {
        this.logoutModal.close();
        session.logout(false);
        await this.switchView('login', true);
      });
    }

    if (this.logoutModal && !('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      this.logoutModal.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, this.logoutModal);
      });
      this.logoutModal.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, this.logoutModal)) {
          this.logoutModal.close();
        }
      });
    }
  }

  updateUserBadge() {
    const user = session.getUser();
    const email = (user?.email || '').trim();
    const role = session.getRole();
    const roleLabel = formatRoleLabel(role);
    const initial = email ? email.charAt(0).toUpperCase() : '';

    if (this.userBadge) {
      this.userBadge.textContent = email;
    }
    if (this.userRoleBadge) {
      this.userRoleBadge.textContent = roleLabel;
    }
    if (this.modalUserEmail) {
      this.modalUserEmail.textContent = email;
    }
    if (this.modalUserRole) {
      this.modalUserRole.textContent = roleLabel;
    }

    const navbarAvatar =
      document.querySelector('.user-info-pill .user-avatar') ||
      document.querySelector('.user-profile-btn .user-avatar') ||
      document.querySelector('.user-avatar');
    if (navbarAvatar) navbarAvatar.textContent = initial;

    const modalAvatar =
      document.querySelector('.user-avatar-tag') ||
      document.querySelector('.logout-account-avatar');
    if (modalAvatar) modalAvatar.textContent = initial;

    this.applyRoleVisibility(role);
  }

  applyRoleVisibility(role) {
    if (!this.navLinks) return;

    this.navLinks.forEach((btn) => {
      const view = btn.getAttribute('data-view');
      const allowed = canAccessRoute(view, role);
      btn.classList.toggle('is-hidden', !allowed);
      btn.disabled = !allowed;
    });

    if (this.brandLink) {
      this.brandLink.setAttribute('href', `#${getDefaultRouteForRole(role)}`);
    }
  }

  async switchView(viewId, updateHash = true) {
    const seq = ++this.navSeq;
    const requested = this.normalizeRoute(viewId);
    const isPublic = this.publicRoutes.includes(requested);
    const authenticated = session.isAuthenticated();
    const role = session.getRole();

    let activeView;

    if (isPublic) {
      activeView = requested;
    } else if (!authenticated) {
      this.hidePrivateShell();
      activeView = 'login';
    } else {
      const normalizedPrivate = requested === 'factura-emitida' ? 'factura-nueva' : requested;
      const fallbackView = getDefaultRouteForRole(role);
      if (this.privateRoutes.includes(normalizedPrivate) && canAccessRoute(normalizedPrivate, role)) {
        activeView = normalizedPrivate;
      } else {
        activeView = fallbackView;
      }
    }

    this.currentView = activeView;

    if ((updateHash || activeView !== requested) && window.location.hash !== `#${activeView}`) {
      window.location.hash = `#${activeView}`;
    }

    if (this.publicRoutes.includes(activeView)) {
      this.hidePrivateShell();

      await viewLoader.renderInto(activeView, this.loginContainer);
      if (seq !== this.navSeq) return;

      if (this.loginContainer) {
        this.loginContainer.style.display = '';
      }

      if (activeView === 'login' && typeof this.viewCallbacks.onLoginMount === 'function') {
        this.viewCallbacks.onLoginMount();
      } else if (activeView === 'forgot' && typeof this.viewCallbacks.onForgotMount === 'function') {
        this.viewCallbacks.onForgotMount();
      }
    } else {
      await this.ensureNavbarMounted();
      if (seq !== this.navSeq) return;

      if (this.mainHeader) this.mainHeader.style.display = '';
      if (this.mainContent) this.mainContent.style.display = '';
      this.updateUserBadge();

      if (this.loginContainer) {
        this.loginContainer.style.display = 'none';
        this.loginContainer.replaceChildren();
      }

      if (this.navLinks) {
        this.navLinks.forEach((btn) => {
          const isTarget = btn.getAttribute('data-view') === activeView;
          btn.classList.toggle('is-active', isTarget);
          btn.setAttribute('aria-current', isTarget ? 'page' : 'false');
        });
      }

      await viewLoader.renderInto(activeView, this.viewContainer);
      if (seq !== this.navSeq) return;

      if (typeof this.viewCallbacks.onModuleMount === 'function') {
        this.viewCallbacks.onModuleMount(activeView);
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
