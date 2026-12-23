export interface TraktAppCredentials {
  clientId: string;
  clientSecret: string;
}

export const TRAKT_BUILTIN_CLIENT_ID = (
  process.env.EXPO_PUBLIC_TRAKT_CLIENT_ID ?? ""
).trim();
export const TRAKT_BUILTIN_CLIENT_SECRET = (
  process.env.EXPO_PUBLIC_TRAKT_CLIENT_SECRET ?? ""
).trim();
export const TRAKT_HAS_BUILTIN_APP = Boolean(TRAKT_BUILTIN_CLIENT_ID);

export function pickTraktCredentials(
  builtin: { clientId?: string | null; clientSecret?: string | null },
  saved: { clientId?: string | null; clientSecret?: string | null },
): TraktAppCredentials {
  const builtinId = (builtin.clientId ?? "").trim();
  if (builtinId) {
    return {
      clientId: builtinId,
      clientSecret: (builtin.clientSecret ?? "").trim(),
    };
  }
  return {
    clientId: (saved.clientId ?? "").trim(),
    clientSecret: (saved.clientSecret ?? "").trim(),
  };
}

export function resolveTraktCredentials(saved: {
  traktClientId: string;
  traktClientSecret: string;
}): TraktAppCredentials {
  return pickTraktCredentials(
    {
      clientId: TRAKT_BUILTIN_CLIENT_ID,
      clientSecret: TRAKT_BUILTIN_CLIENT_SECRET,
    },
    {
      clientId: saved.traktClientId,
      clientSecret: saved.traktClientSecret,
    },
  );
}
