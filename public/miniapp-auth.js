import { sdk } from 'https://esm.sh/@farcaster/miniapp-sdk';

let readyPromise;

async function ensureMiniAppReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      try {
        await sdk.actions.ready();
      } catch (_) {
        // Some hosts may resolve context/auth without a separate ready acknowledgement.
      }

      return sdk.context;
    })();
  }

  return readyPromise;
}

export async function miniAppAuthFetch(input, init) {
  await ensureMiniAppReady();

  if (!sdk.quickAuth || typeof sdk.quickAuth.getToken !== 'function') {
    throw new Error('Mini App authentication is unavailable in this context');
  }

  const fetchWithToken = async (force = false) => {
    const { token } = await sdk.quickAuth.getToken({ force });
    const headers = new Headers(init?.headers);
    headers.set('Authorization', 'Bearer ' + token);

    return fetch(input, {
      ...init,
      headers
    });
  };

  const response = await fetchWithToken();

  if (response.status !== 401) {
    return response;
  }

  return fetchWithToken(true);
}

export async function ensureMiniAppAuthToken(force = false) {
  await ensureMiniAppReady();

  if (!sdk.quickAuth || typeof sdk.quickAuth.getToken !== 'function') {
    throw new Error('Mini App authentication is unavailable in this context');
  }

  return sdk.quickAuth.getToken({ force });
}