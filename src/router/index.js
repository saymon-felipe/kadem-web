import { createRouter, createWebHistory } from 'vue-router';

import homeView from "../views/homeView.vue";
import authView from "../views/authView.vue";
import logoutView from '../views/logoutView.vue';
import resetPasswordView from "../views/resetPasswordView.vue";
import inviteLandindView from "../views/InviteLanding.vue";
import { useAppStore } from '../stores/app.js';

const routes = [
  {
    path: "/",
    name: "Home",
    component: homeView,
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/logout',
    name: 'Logout',
    component: logoutView,
    meta: {
      requiresAuth: true
    }
  },
  {
    path: "/auth",
    name: "Auth",
    component: authView,
    meta: {
      requiresGuest: true,
      forceLightTheme: true
    }
  },
  {
    path: "/reset_password",
    name: "ResetPassword",
    component: resetPasswordView,
    meta: {
      public: true,
      forceLightTheme: true
    }
  },
  {
    path: '/invite/landing',
    name: 'invite-landing',
    component: inviteLandindView,
    meta: {
      public: true,
      forceLightTheme: true
    }
  },
  {
    path: "/alexa-auth",
    name: "AlexaAuth",
    component: () => import("../views/alexaAuthView.vue"),
    meta: {
      public: true,
      forceLightTheme: true
    }
  },
  {
    path: '/health/card/:token',
    name: 'HealthPublicCard',
    component: () => import('../views/HealthPublicCardView.vue'),
    meta: {
      public: true,
      forceLightTheme: true,
    },
  },
  {
    path: '/render/retrospective',
    name: 'RetrospectiveRender',
    component: () => import('../views/RetrospectiveRenderView.vue'),
    meta: {
      public: true,
      bare: true,
    },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: { name: 'Auth' }
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

router.beforeEach(async (to, from, next) => {
  if (to.meta.public) {
    next();
    return;
  }

  const { useAuthStore } = await import('../stores/auth.js');
  const authStore = useAuthStore();

  if (authStore.isAuthenticated === null) {
    await authStore.checkAuthStatus();
  }

  const is_authenticated = authStore.isLoggedIn;
  // Um modal com histórico próprio (BaseModal, handle-mobile-back) fecha chamando history.back(); o
  // popstate resultante reentra aqui pra MESMA rota (to.fullPath === from.fullPath), não uma navegação de
  // verdade. Sem essa checagem, terminar o login numa página "requiresGuest" (ex.: /auth, mostrando um
  // convite pós-login) manda a pessoa pra Home assim que o primeiro desses modais fecha.
  const is_same_route = to.fullPath === from.fullPath;

  if (to.meta.requiresAuth && !is_authenticated) {
    next({ name: 'Auth' });
  } else if (to.meta.requiresGuest && is_authenticated && !is_same_route) {
    next({ name: 'Home' });
  } else {
    next();
  }
});

router.afterEach((to) => {
  const appStore = useAppStore();
  appStore.syncThemeForRoute(to, { deferInternal: true });
});

router.onError((error) => {
  const chunkFailedMessage = /Loading chunk [\d]+ failed/;
  const dynamicImportFailedMessage = /dynamically imported module/;
  const importFailedMessage = /error loading dynamic model/;

  if (
    error.message.match(chunkFailedMessage) ||
    error.message.match(dynamicImportFailedMessage) ||
    error.message.match(importFailedMessage)
  ) {
    if (navigator.onLine) {
      console.log('[Router] Chunk load error detected, reloading...');
      window.location.reload(true);
    } else {
      console.warn('[Router] Chunk load failed while offline. Keeping the cached route active.');
    }
  }
});

export default router;
