(function () {
  'use strict';
  var authorizedConnection = null;

  function auth() { return window.DoctrineAuth; }
  function withTimeout(promise, milliseconds, message) {
    var timer;
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(new Error(message)); }, milliseconds);
      })
    ]).then(function (value) { clearTimeout(timer); return value; }, function (error) {
      clearTimeout(timer);
      throw error;
    });
  }
  function request(method, payload) {
    return withTimeout(auth().jeton(), 12000, 'Session non disponible. Reconnectez-vous puis réessayez.').then(function (token) {
      if (!token) throw new Error('Session expirée. Reconnectez-vous à DOCTRINE.');
      return withTimeout(fetch(auth().url + '/functions/v1/doctrine-event-push', {
        method: method,
        headers: { apikey: auth().key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
        cache: 'no-store'
      }), 15000, 'Le serveur de notifications ne répond pas. Vérifiez la connexion.');
    }).then(function (response) {
      return withTimeout(response.json().catch(function () { return {}; }), 8000,
        'Réponse du serveur de notifications incomplète.').then(function (data) {
        if (!response.ok) {
          var error = new Error(data.error || ('Erreur du serveur (' + response.status + ').'));
          error.status = response.status;
          throw error;
        }
        return data;
      });
    });
  }
  function saveSubscription(sub, onStage) {
    if (onStage) onStage('Enregistrement sécurisé de l’appareil auprès de DOCTRINE…');
    return request('POST', { type: 'subscribe', subscription: sub.toJSON() });
  }
  function createSubscription(registration, onStage) {
    if (onStage) onStage('Récupération de la clé de sécurité…');
    return request('GET').then(function (config) {
      if (!config || typeof config.publicKey !== 'string' || !config.publicKey) {
        throw new Error('Clé VAPID absente de la configuration Supabase.');
      }
      var key = config.publicKey.replace(/-/g, '+').replace(/_/g, '/');
      while (key.length % 4) key += '=';
      var appKey = Uint8Array.from(atob(key), function (ch) { return ch.charCodeAt(0); });
      if (onStage) onStage('Création de l’abonnement sur cet appareil…');
      return withTimeout(
        registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey }),
        15000,
        'Le navigateur ne termine pas la création de l’abonnement.'
      );
    }).then(function (sub) { return saveSubscription(sub, onStage); });
  }

  function isPushSupported() {
    return !!(auth() && auth().jeton && 'serviceWorker' in navigator && 'PushManager' in window &&
      'Notification' in window && window.isSecureContext);
  }

  function isAppleMobile() {
    var userAgent = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(userAgent) ||
      navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function isStandaloneApp() {
    return navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  function getPermissionSettingsHint() {
    var hostname = window.location.hostname;
    if (isAppleMobile()) {
      return 'Sur iPhone/iPad, ouvrez Réglages > Notifications, autorisez ANC/DOCTRINE, puis revenez ici.';
    }
    if (/Android/i.test(navigator.userAgent || '')) {
      return 'Sur Android : Chrome > ⋮ > Paramètres > Paramètres des sites > Notifications > ' +
        hostname + ' > Autoriser.';
    }
    return 'Ouvrez les paramètres du navigateur, autorisez les notifications pour ' + hostname +
      ', puis revenez ici.';
  }

  function renderAppleMobileHint() {
    var old = document.getElementById('doctrine-push-settings');
    if (old) old.remove();

    var panel = document.createElement('aside');
    panel.id = 'doctrine-push-settings';
    panel.setAttribute('aria-label', 'Notifications DOCTRINE');
    panel.style.cssText = 'position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483647;width:min(340px,calc(100vw - 24px));max-width:calc(100vw - 24px);box-sizing:border-box;padding:14px;background:linear-gradient(145deg,#24352d,#131c1b);color:#f2f5ee;border:1px solid rgba(216,184,91,.58);border-radius:12px;box-shadow:0 8px 26px #0008;font:14px/1.4 system-ui;';
    var heading = document.createElement('strong');
    heading.textContent = 'Notifications DOCTRINE';
    var help = document.createElement('p');
    help.setAttribute('role', 'status');
    help.textContent = 'Sur iPhone/iPad, les alertes nécessitent iOS/iPadOS 16.4+ et l’application ajoutée à l’écran d’accueil. Dans Safari : Partager > Ajouter à l’écran d’accueil, puis ouvrez l’icône DOCTRINE.';
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Fermer';
    close.style.cssText = 'min-height:44px;padding:10px 14px;border:1px solid rgba(216,184,91,.7);border-radius:7px;background:#293d32;color:#f1f5ed;font:inherit;font-weight:700;touch-action:manipulation;';
    close.addEventListener('click', function () { panel.remove(); });
    panel.append(heading, help, close);
    document.body.appendChild(panel);
  }

  function connectAuthorizedDevice() {
    if (authorizedConnection) return authorizedConnection;
    var connection = withTimeout(
      navigator.serviceWorker.ready,
      12000,
      'Le service de notifications du navigateur ne démarre pas.'
    ).then(function (registration) {
      return withTimeout(
        registration.pushManager.getSubscription(),
        8000,
        'Le navigateur ne répond pas à la vérification des notifications.'
      ).then(function (sub) {
        if (!sub) return createSubscription(registration);
        return saveSubscription(sub).catch(function (error) {
          // A stale or malformed browser subscription cannot be repaired server-side.
          // Replace it once, then let the existing error UI handle any remaining failure.
          if (error.status !== 400 || !/invalid subscription/i.test(error.message || '')) throw error;
          return withTimeout(sub.unsubscribe(), 8000,
            'L’ancien abonnement de notifications ne peut pas être remplacé.').then(function () {
            return createSubscription(registration);
          });
        });
      });
    });
    authorizedConnection = connection.then(function (result) {
      authorizedConnection = null;
      return result;
    }, function (error) {
      authorizedConnection = null;
      throw error;
    });
    return authorizedConnection;
  }

  function render(initialError) {
    // Chaque carte possède son propre état : un second rendu (connexion,
    // actualisation ou reprise) ne peut plus piloter le bouton d'un autre rendu.
    var button, status, activationStarted = false;
    function setStatus(message) { if (status) status.textContent = message; }
    function hideWhenActivated() {
      if (panel && panel.parentNode) panel.remove();
    }
    if (!isPushSupported()) return;

    var old = document.getElementById('doctrine-push-settings');
    if (old) old.remove();

    var panel = document.createElement('aside');
    panel.id = 'doctrine-push-settings';
    panel.setAttribute('aria-label', 'Notifications DOCTRINE');
    panel.style.cssText = 'position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483647;width:min(340px,calc(100vw - 24px));max-width:calc(100vw - 24px);box-sizing:border-box;padding:14px;background:linear-gradient(145deg,#24352d,#131c1b);color:#f2f5ee;border:1px solid rgba(216,184,91,.58);border-radius:12px;box-shadow:0 8px 26px #0008;font:14px/1.4 system-ui;pointer-events:auto;';
    var heading = document.createElement('strong');
    heading.textContent = 'Notifications DOCTRINE';
    status = document.createElement('p');
    status.style.margin = '6px 0';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Autoriser les notifications';
    button.disabled = false;
    button.style.cssText = 'display:block;width:100%;min-height:52px;padding:14px 16px;border:1px solid rgba(216,184,91,.7);border-radius:7px;background:linear-gradient(145deg,#385640,#243c30);color:#f1f5ed;font-size:16px;font-weight:700;cursor:pointer;touch-action:manipulation;pointer-events:auto;-webkit-tap-highlight-color:rgba(216,184,91,.2);';
    var closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Fermer';
    closeButton.setAttribute('aria-label', 'Fermer le message des notifications');
    closeButton.style.cssText = 'display:block;min-height:44px;margin:8px 0 0 auto;padding:8px 12px;border:1px solid rgba(255,255,255,.25);border-radius:7px;background:transparent;color:#f1f5ed;font:inherit;cursor:pointer;touch-action:manipulation;';
    closeButton.addEventListener('click', hideWhenActivated);
    panel.append(heading, status, button, closeButton);
    document.body.appendChild(panel);

    function showError(error) {
      var message = error && error.message ? error.message : '';
      setStatus(error && error.status === 401
        ? 'Session à renouveler : déconnectez-vous puis reconnectez-vous à DOCTRINE.'
        : (/Failed to fetch|NetworkError|Load failed/i.test(message)
          ? 'Service push inaccessible. Vérifiez la connexion puis réessayez.'
          : (message || 'Activation impossible. Réessayez.')));
      activationStarted = false;
      button.disabled = false;
      button.textContent = 'Réessayer';
    }

    function activateFromTap(event) {
      if (event && event.preventDefault) event.preventDefault();
      if (button.disabled || activationStarted) return;
      activationStarted = true;
      // Garde-fou global : aucun délai de notification ne doit bloquer l'interface.
      var activationWatchdog = setTimeout(function () {
        if (!activationStarted) return;
        activationStarted = false;
        button.disabled = false;
        button.textContent = 'Réessayer';
        setStatus('Activation interrompue : le navigateur ne répond pas. Fermez puis rouvrez le site et réessayez.');
      }, 45000);
      button.disabled = true;
      button.textContent = 'Activation…';
      setStatus('Demande d’autorisation en cours…');

      // La demande de permission est déclenchée directement par le toucher utilisateur.
      (Notification.permission === 'granted'
        ? Promise.resolve('granted')
        : withTimeout(Notification.requestPermission(), 20000, 'Le navigateur ne répond pas à la demande. Vérifiez les autorisations du site puis réessayez.')).then(function (permission) {
        if (permission !== 'granted') {
          if (permission === 'denied') {
            button.disabled = false;
            button.textContent = 'J’ai autorisé — vérifier';
            setStatus(getPermissionSettingsHint());
            return null;
          }
          throw new Error('Autorisation non accordée.');
        }
        setStatus('Démarrage du service de notifications…');
        return withTimeout(navigator.serviceWorker.ready, 12000, 'Le service de notifications du navigateur ne démarre pas. Fermez puis rouvrez le site, et réessayez.').then(function (registration) {
          setStatus('Vérification de l’abonnement sur cet appareil…');
          return withTimeout(registration.pushManager.getSubscription(), 8000,
            'Le navigateur ne répond pas à la vérification de l’abonnement push. Fermez puis rouvrez le site.').then(function (sub) {
            return withTimeout(sub ? saveSubscription(sub, setStatus) : createSubscription(registration, setStatus), 20000,
              'La création ou la synchronisation de l’abonnement prend trop de temps. Vérifiez le réseau et réessayez.');
          });
        });
      }).then(function (result) {
        if (result === null) {
          clearTimeout(activationWatchdog);
          activationStarted = false;
          button.disabled = false;
          return;
        }
        clearTimeout(activationWatchdog);
        activationStarted = false;
        hideWhenActivated();
      }).catch(function (error) {
        clearTimeout(activationWatchdog);
        showError(error);
      });
    }

    if (Notification.permission === 'denied') {
      // Le navigateur a mémorisé un refus : aucune API web ne peut lever ce blocage.
      // Afficher une aide persistante et permettre de relancer immédiatement
      // l’activation après modification de l’autorisation du domaine courant.
      button.hidden = false;
      button.disabled = false;
      button.textContent = 'Débloquer les notifications';
      setStatus('Notifications bloquées pour ' + window.location.hostname +
        '. ' + getPermissionSettingsHint());
      button.addEventListener('click', function () {
        var permission = Notification.permission;
        if (permission === 'granted') {
          connectForCurrentSession();
          return;
        }
        if (permission === 'default') {
          activateFromTap();
          return;
        }
        button.textContent = 'J’ai autorisé — vérifier';
        setStatus(getPermissionSettingsHint());
      }, false);
    } else {
      button.hidden = false;
      button.disabled = false;
      button.addEventListener('click', activateFromTap, false);
      setStatus(initialError
        ? 'Connexion automatique impossible : ' + (initialError.message || 'touchez pour réessayer.')
        : Notification.permission === 'granted'
          ? 'Autorisation déjà accordée. Touchez pour finaliser l’activation sur cet appareil.'
        : 'Touchez le bouton pour autoriser les alertes DOCTRINE.');
      if (initialError) button.textContent = 'Réessayer';
    }

  }

  function connectForCurrentSession() {
    auth().jeton().then(function (token) {
      if (!token) return;
      if (!isPushSupported()) {
        if (isAppleMobile()) renderAppleMobileHint();
        return;
      }
      if (isAppleMobile() && !isStandaloneApp()) {
        renderAppleMobileHint();
        return;
      }
      if (Notification.permission !== 'granted') {
        render();
        return;
      }
      connectAuthorizedDevice().then(function () {
        var panel = document.getElementById('doctrine-push-settings');
        if (panel) panel.remove();
      }).catch(function (error) {
        console.warn('Reconnexion automatique des notifications impossible.', error);
        render(error);
      });
    }).catch(function (error) {
      console.warn('Vérification de la session notifications impossible.', error);
    });
  }

  function init() {
    if (!auth() || typeof auth().jeton !== 'function') return;
    connectForCurrentSession();
    document.addEventListener('doctrine:login', connectForCurrentSession);
    document.addEventListener('doctrine:logout', function () {
      var panel = document.getElementById('doctrine-push-settings'); if (panel) panel.remove();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();