import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'url';
import pkg from 'pg';
import { betterAuth } from 'better-auth';
import { expo } from '@better-auth/expo';
import { bearer } from 'better-auth/plugins';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const { Pool } = pkg;

dotenv.config();

const { DATABASE_URL, PGHOST, PGDATABASE, PGUSER, PGPASSWORD, PGPORT = 5432 } = process.env;

const pool = new Pool(
  DATABASE_URL
    ? {
        connectionString: DATABASE_URL,
        ssl: { rejectUnauthorized: false },
      }
    : {
        host: PGHOST,
        database: PGDATABASE,
        user: PGUSER,
        password: PGPASSWORD,
        port: Number(PGPORT),
        ssl: { rejectUnauthorized: false },
      }
);

// Without a listener, a dropped idle connection emits an unhandled 'error' and crashes the backend.
pool.on('error', (error) => {
  console.error('Postgres pool error:', error);
});

const app = express();

app.use((req, res, next) => {
  const setHeader = res.setHeader;
  const writeHead = res.writeHead;

  const shouldUseSingleHeaderValue = (name: string) =>
    ['access-control-allow-origin', 'access-control-allow-credentials', 'access-control-max-age'].includes(
      name.toLowerCase()
    );

  const isCorsHeader = (name: string) =>
    name.toLowerCase().startsWith('access-control-') || name.toLowerCase() === 'vary';

  const dedupeHeaderValue = (value: unknown, joinValues = true) => {
    if (!value) return value;

    const values = (Array.isArray(value) ? value : [value])
      .flatMap((entry) => String(entry).split(','))
      .map((entry) => entry.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(values));
    if (unique.length === 0) return value;

    return joinValues ? unique.join(', ') : unique[0];
  };

  res.setHeader = function setHeaderWithDedupedCorsHeaders(name: string, value: number | string | readonly string[]) {
    if (isCorsHeader(name)) {
      const normalized = dedupeHeaderValue(value, !shouldUseSingleHeaderValue(name));
      if (normalized) {
        return setHeader.call(this, name, normalized as string);
      }
    }

    return setHeader.call(this, name, value);
  } as typeof res.setHeader;

  const normalizeResponseHeader = (name: string, joinValues = true) => {
    const value = res.getHeader(name);
    const normalized = dedupeHeaderValue(value, joinValues);
    if (normalized) {
      res.setHeader(name, normalized as string);
    }
  };

  const dedupeWriteHeadHeaderBag = (headers: unknown): unknown => {
    if (!headers) return headers;

    const assignNormalizedHeader = (target: Record<string, unknown>, name: string, value: unknown) => {
      const existingKey = Object.keys(target).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
      if (existingKey) {
        target[existingKey] = [target[existingKey], value].flat();
        return;
      }

      target[name] = value;
    };

    if (Array.isArray(headers)) {
      const normalized: Record<string, unknown> = {};
      for (let index = 0; index < headers.length; index += 1) {
        const entry = headers[index];
        if (Array.isArray(entry) && entry.length >= 2) {
          assignNormalizedHeader(normalized, String(entry[0]), entry[1]);
          continue;
        }

        if (typeof entry === 'string' && index + 1 < headers.length) {
          assignNormalizedHeader(normalized, entry, headers[index + 1]);
          index += 1;
        }
      }

      return dedupeWriteHeadHeaderBag(normalized);
    }

    if (typeof Headers !== 'undefined' && headers instanceof Headers) {
      const normalized: Record<string, unknown> = {};
      headers.forEach((value, key) => assignNormalizedHeader(normalized, key, value));
      return dedupeWriteHeadHeaderBag(normalized);
    }

    if (typeof headers !== 'object') {
      return headers;
    }

    const bag = headers as Record<string, unknown>;
    const normalizeBagHeader = (name: string, joinValues = true) => {
      const key = Object.keys(bag).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
      if (!key) return;

      const normalized = dedupeHeaderValue(bag[key], joinValues);
      if (!normalized) return;

      bag[key] = normalized;
    };

    normalizeBagHeader('Access-Control-Allow-Origin', false);
    normalizeBagHeader('Access-Control-Allow-Credentials', false);
    normalizeBagHeader('Access-Control-Allow-Methods');
    normalizeBagHeader('Access-Control-Allow-Headers');
    normalizeBagHeader('Access-Control-Max-Age', false);
    normalizeBagHeader('Vary');

    return bag;
  };

  res.writeHead = function writeHeadWithDedupedCorsHeaders(...args: any[]) {
    normalizeResponseHeader('Access-Control-Allow-Origin', false);
    normalizeResponseHeader('Access-Control-Allow-Credentials', false);
    normalizeResponseHeader('Access-Control-Allow-Methods');
    normalizeResponseHeader('Access-Control-Allow-Headers');
    normalizeResponseHeader('Access-Control-Max-Age', false);
    normalizeResponseHeader('Vary');

    const maybeHeadersIndex = typeof args[1] === 'string' ? 2 : 1;
    if (args[maybeHeadersIndex]) {
      args[maybeHeadersIndex] = dedupeWriteHeadHeaderBag(args[maybeHeadersIndex]);
    }

    return writeHead.apply(this, args as any);
  } as typeof res.writeHead;

  next();
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const port = Number(process.env.PORT || 3000);
const backendUrl = process.env.BETTER_AUTH_URL || process.env.BACKEND_URL || `http://localhost:${port}`;
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const isProduction = process.env.NODE_ENV === 'production';
const rawTunnelDomain = (process.env.TUNNEL_DOMAIN || 'launchpulse.ai').replace(/^https?:\/\//, '').trim();
const tunnelDomain = rawTunnelDomain || 'launchpulse.ai';
const rawAppScheme = (process.env.EXPO_APP_SCHEME || process.env.APP_SCHEME || 'launchpulse').trim();
const appScheme = rawAppScheme.replace(/:\/\/.*$/, '').replace(/[^a-zA-Z0-9+.-]/g, '') || 'launchpulse';
const nativeOAuthCallbackUrl = `${appScheme}://callback`;
const appleJWKS = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

const parseEnvList = (value?: string): string[] =>
  (value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const isLocalhostOrigin = (origin: string): boolean => /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin);

const isTrustedTunnelOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();

    if (host.endsWith('.launchpulse.ai')) {
      return true;
    }

    if (tunnelDomain && tunnelDomain !== 'launchpulse.ai') {
      return host.endsWith(`.${tunnelDomain.toLowerCase()}`);
    }

    return false;
  } catch {
    return false;
  }
};

const isTrustedModalOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase().endsWith('.modal.host');
  } catch {
    return false;
  }
};

const isProxyManagedCorsOrigin = (origin?: string): boolean => {
  if (!origin) return false;

  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && /\.daytonaproxy\d*\.eu$/i.test(parsed.hostname);
  } catch {
    return false;
  }
};

const authOriginCandidates = [
  frontendUrl,
  backendUrl,
  process.env.EXPO_PUBLIC_FRONTEND_URL,
  process.env.EXPO_PUBLIC_API_URL,
  ...parseEnvList(process.env.ALLOWED_ORIGINS),
].filter(Boolean) as string[];

const isTunnelEnvironment =
  Boolean(process.env.TUNNEL_DOMAIN) ||
  authOriginCandidates.some((origin) => isTrustedTunnelOrigin(origin) || isTrustedModalOrigin(origin));

const allowedOrigins = Array.from(
  new Set(
    [
      frontendUrl,
      process.env.EXPO_PUBLIC_FRONTEND_URL,
      ...parseEnvList(process.env.ALLOWED_ORIGINS),
    ].filter(Boolean) as string[]
  )
);

const appCors = cors({
  origin: (origin, callback) => {
    if (typeof origin === 'string' && isProxyManagedCorsOrigin(origin)) {
      callback(null, false);
      return;
    }

    const localhostOrigin = typeof origin === 'string' && isLocalhostOrigin(origin);
    const isTunnelOrigin = typeof origin === 'string' && isTrustedTunnelOrigin(origin);
    const modalOrigin = typeof origin === 'string' && isTrustedModalOrigin(origin);
    if (!origin || allowedOrigins.includes(origin) || localhostOrigin || isTunnelOrigin || modalOrigin) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/auth/') && !req.path.startsWith('/api/auth/apple/native')) {
    next();
    return;
  }
  appCors(req, res, next);
});
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const toHeaders = (headers: Record<string, string | string[] | undefined>): Headers => {
  const converted = new Headers();

  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string') {
      converted.set(key, value);
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        converted.append(key, item);
      }
    }
  }

  return converted;
};

const readRawBody = async (req: express.Request): Promise<Buffer | undefined> => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return undefined;
  }

  if (req.body !== undefined) {
    return Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
};

const normalizeRepeatedHeader = (value: string, singleValue = false): string => {
  const values = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(values));
  return singleValue ? unique[0] || value : unique.join(', ');
};

const setBetterAuthCorsHeaders = (req: express.Request, res: express.Response) => {
  const origin = req.headers.origin;
  const isAllowedOrigin =
    typeof origin === 'string' &&
    (allowedOrigins.includes(origin) ||
      isLocalhostOrigin(origin) ||
      isTrustedTunnelOrigin(origin) ||
      isTrustedModalOrigin(origin));

  for (const headerName of res.getHeaderNames()) {
    const lowerName = headerName.toLowerCase();
    if (lowerName.startsWith('access-control-') || lowerName === 'vary') {
      res.removeHeader(headerName);
    }
  }

  if (isProxyManagedCorsOrigin(origin)) {
    return;
  }

  if (isAllowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
};

const sendBetterAuthResponse = async (req: express.Request, res: express.Response, response: Response) => {
  const responseHeaders = response.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const setCookies = typeof responseHeaders.getSetCookie === 'function' ? responseHeaders.getSetCookie() : [];

  setBetterAuthCorsHeaders(req, res);

  response.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (lowerKey === 'set-cookie' || lowerKey.startsWith('access-control-') || lowerKey === 'vary') {
      return;
    }

    const singleValue =
      lowerKey === 'access-control-allow-origin' ||
      lowerKey === 'access-control-allow-credentials' ||
      lowerKey === 'access-control-max-age';
    res.setHeader(key, normalizeRepeatedHeader(value, singleValue));
  });

  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies);
  }

  res.status(response.status);
  const body = Buffer.from(await response.arrayBuffer());
  if (body.byteLength === 0 || req.method === 'HEAD') {
    res.end();
    return;
  }

  res.send(body);
};

const betterAuthSecret =
  process.env.BETTER_AUTH_SECRET?.trim() ||
  process.env.JWT_SECRET?.trim() ||
  crypto.randomBytes(32).toString('base64');

if (!process.env.BETTER_AUTH_SECRET) {
  console.warn(
    '[auth] BETTER_AUTH_SECRET is missing. Using a fallback secret for this process. ' +
      'Set BETTER_AUTH_SECRET in backend/.env to persist sessions across restarts.'
  );
}

const trustedOrigins = Array.from(
  new Set(
    [
      nativeOAuthCallbackUrl,
      `${nativeOAuthCallbackUrl}/*`,
      'exp://*/*',
      'exps://*/*',
      'http://localhost:*',
      'http://127.0.0.1:*',
      `https://*.${tunnelDomain}`,
      'https://*.launchpulse.ai',
      'https://*.modal.host',
      'https://appleid.apple.com',
      frontendUrl,
      backendUrl,
      ...parseEnvList(process.env.ALLOWED_ORIGINS),
    ].filter(Boolean) as string[]
  )
);

const readEnv = (key: string): string => process.env[key]?.trim() || '';

const normalizeApplePrivateKey = (value?: string): string => {
  const raw = (value || '').trim();
  if (!raw) return raw;
  if (raw.includes('\\n')) return raw.replace(/\\n/g, '\n');
  if (raw.includes('\n')) return raw;

  const begin = '-----BEGIN PRIVATE KEY-----';
  const end = '-----END PRIVATE KEY-----';
  if (!raw.includes(begin) || !raw.includes(end)) return raw;

  const body = raw
    .replace(begin, '')
    .replace(end, '')
    .replace(/\s+/g, '')
    .trim();
  const wrapped = body.match(/.{1,64}/g)?.join('\n') || body;
  return `${begin}\n${wrapped}\n${end}`;
};

const createAppleClientSecret = ({
  teamId,
  clientId,
  keyId,
  privateKey,
}: {
  teamId: string;
  clientId: string;
  keyId: string;
  privateKey: string;
}): string =>
  jwt.sign({}, privateKey, {
    algorithm: 'ES256',
    audience: 'https://appleid.apple.com',
    expiresIn: 15777000, // Apple's maximum is roughly 6 months.
    issuer: teamId,
    keyid: keyId,
    subject: clientId,
  });

const socialProviders: Record<string, any> = {};

const googleClientId = readEnv('GOOGLE_CLIENT_ID') || readEnv('GOOGLE_WEB_CLIENT_ID');
const googleClientSecret = readEnv('GOOGLE_CLIENT_SECRET');
if (googleClientId && googleClientSecret) {
  socialProviders.google = {
    clientId: googleClientId,
    clientSecret: googleClientSecret,
  };
  console.log('[auth] Google social provider enabled');
}

const appleClientId = readEnv('APPLE_CLIENT_ID') || readEnv('APPLE_SERVICE_ID');
const appleTeamId = readEnv('APPLE_TEAM_ID');
const appleKeyId = readEnv('APPLE_KEY_ID');
const applePrivateKey = normalizeApplePrivateKey(readEnv('APPLE_PRIVATE_KEY'));
const appleStaticClientSecret = readEnv('APPLE_CLIENT_SECRET');
const appleAppBundleIdentifier = readEnv('APPLE_APP_BUNDLE_IDENTIFIER') || readEnv('APPLE_BUNDLE_ID');

if (appleClientId && (appleStaticClientSecret || (appleTeamId && appleKeyId && applePrivateKey))) {
  try {
    const appleClientSecret =
      appleStaticClientSecret ||
      createAppleClientSecret({
        teamId: appleTeamId,
        clientId: appleClientId,
        keyId: appleKeyId,
        privateKey: applePrivateKey,
      });

    socialProviders.apple = {
      clientId: appleClientId,
      clientSecret: appleClientSecret,
      ...(appleAppBundleIdentifier ? { appBundleIdentifier: appleAppBundleIdentifier } : {}),
    };
    console.log('[auth] Apple social provider enabled');
  } catch (error) {
    console.error('[auth] Failed to configure Apple social provider:', error instanceof Error ? error.message : error);
  }
}

const auth = betterAuth({
  database: pool,
  secret: betterAuthSecret,
  baseURL: backendUrl,
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    requireEmailVerification: false,
  },
  socialProviders,
  trustedOrigins,
  plugins: [
    expo(),
    bearer(),
  ],
  advanced: {
    crossSubDomainCookies: {
      enabled: true,
    },
    trustedProxyHeaders: true,
    disableCSRFCheck: true,
    defaultCookieAttributes: (isProduction || isTunnelEnvironment)
      ? {
          sameSite: 'none',
          secure: true,
          partitioned: true,
        }
      : {
          sameSite: 'lax',
          secure: false,
        },
  },
});

interface AuthRequest extends express.Request {
  authSession?: any;
}

const attachSession: express.RequestHandler = async (req, _res, next) => {
  try {
    const session = await auth.api.getSession({
      headers: toHeaders(req.headers as Record<string, string | string[] | undefined>),
    });
    (req as AuthRequest).authSession = session;
  } catch (error) {
    console.warn('[auth] Failed to resolve session:', error instanceof Error ? error.message : error);
    (req as AuthRequest).authSession = null;
  }

  next();
};

const requireAuth: express.RequestHandler = (req, res, next) => {
  const authSession = (req as AuthRequest).authSession;
  if (!authSession?.user) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  next();
};

type AppleFullName = {
  givenName?: string | null;
  familyName?: string | null;
} | null;

const createSessionToken = () => crypto.randomBytes(32).toString('hex');

const createBetterAuthSession = async (userId: string, req: express.Request) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);
  const token = createSessionToken();
  const id = crypto.randomUUID();

  await pool.query(
    `INSERT INTO "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, expiresAt, token, now, now, req.ip || null, req.get('user-agent') || null, userId]
  );

  return {
    id,
    token,
    userId,
    expiresAt,
    createdAt: now,
    updatedAt: now,
  };
};

const resolveAppleDisplayName = (fullName: AppleFullName): string => {
  const name = [fullName?.givenName, fullName?.familyName].filter(Boolean).join(' ').trim();
  return name || 'Apple User';
};

const initializeDatabase = async () => {
  const statements = [
    `CREATE TABLE IF NOT EXISTS "user" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL UNIQUE,
      "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
      "image" TEXT,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "session" (
      "id" TEXT PRIMARY KEY,
      "expiresAt" TIMESTAMPTZ NOT NULL,
      "token" TEXT NOT NULL UNIQUE,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "ipAddress" TEXT,
      "userAgent" TEXT,
      "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS "account" (
      "id" TEXT PRIMARY KEY,
      "accountId" TEXT NOT NULL,
      "providerId" TEXT NOT NULL,
      "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "accessToken" TEXT,
      "refreshToken" TEXT,
      "idToken" TEXT,
      "accessTokenExpiresAt" TIMESTAMPTZ,
      "refreshTokenExpiresAt" TIMESTAMPTZ,
      "scope" TEXT,
      "password" TEXT,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "verification" (
      "id" TEXT PRIMARY KEY,
      "identifier" TEXT NOT NULL,
      "value" TEXT NOT NULL,
      "expiresAt" TIMESTAMPTZ NOT NULL,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId")`,
    `CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId")`,
    `CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "account_provider_account_uidx" ON "account" ("providerId", "accountId")`,
  ];

  for (const statement of statements) {
    await pool.query(statement);
  }

  console.log('Database initialized successfully');
};

// Starts social OAuth as a top-level backend navigation so Better Auth's
// temporary state cookie is created first-party before Apple/Google redirects.
app.get('/api/auth/start-social/:provider', async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    if (!['apple', 'google'].includes(provider)) {
      res.status(400).json({ message: 'Unsupported social provider' });
      return;
    }

    const callbackURL =
      typeof req.query.callbackURL === 'string' && req.query.callbackURL ? req.query.callbackURL : nativeOAuthCallbackUrl;

    const response = await auth.handler(
      new Request(`${backendUrl}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: frontendUrl,
        },
        body: JSON.stringify({ provider, callbackURL }),
      })
    );

    const responseHeaders = response.headers as Headers & {
      getSetCookie?: () => string[];
    };
    const setCookies = typeof responseHeaders.getSetCookie === 'function'
      ? responseHeaders.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);

    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies);
    }

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.url) {
      res.status(response.status || 500).json(data || { message: 'Failed to start social sign-in' });
      return;
    }

    res.redirect(data.url);
  } catch (error) {
    console.error('[auth] Failed to start top-level social sign-in:', error);
    res.status(500).json({ message: 'Failed to start social sign-in' });
  }
});

// Native iOS Sign in with Apple sends an Apple identity token instead of using
// the web OAuth redirect. Verify it, then create a normal Better Auth session.
app.post('/api/auth/apple/native', async (req, res) => {
  const {
    identityToken,
    fullName,
    email,
  }: {
    identityToken?: string;
    fullName?: AppleFullName;
    email?: string | null;
  } = req.body || {};

  if (!identityToken) {
    res.status(400).json({ message: 'Missing Apple identity token' });
    return;
  }

  const appleNativeAudience = appleAppBundleIdentifier;
  if (!appleNativeAudience) {
    res.status(500).json({
      message: 'Apple native sign-in is missing APPLE_APP_BUNDLE_IDENTIFIER',
    });
    return;
  }

  try {
    const { payload } = await jwtVerify(identityToken, appleJWKS, {
      issuer: 'https://appleid.apple.com',
      audience: appleNativeAudience,
    });

    const appleUserId = typeof payload.sub === 'string' ? payload.sub : null;
    if (!appleUserId) {
      res.status(401).json({ message: 'Invalid Apple identity token' });
      return;
    }

    const verifiedEmail = typeof payload.email === 'string' ? payload.email : null;
    const normalizedEmail = (verifiedEmail || email || `${appleUserId}@apple-private.local`).trim().toLowerCase();
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

    const existingAccount = await pool.query(
      `SELECT u."id", u."name", u."email", u."emailVerified", u."image"
       FROM "account" a
       JOIN "user" u ON u."id" = a."userId"
       WHERE a."providerId" = $1 AND a."accountId" = $2
       LIMIT 1`,
      ['apple', appleUserId]
    );

    let user = existingAccount.rows[0] || null;

    if (!user) {
      const existingUser = await pool.query(
        `SELECT "id", "name", "email", "emailVerified", "image"
         FROM "user"
         WHERE lower("email") = lower($1)
         LIMIT 1`,
        [normalizedEmail]
      );

      user = existingUser.rows[0] || null;

      if (!user) {
        const now = new Date();
        const createdUser = await pool.query(
          `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING "id", "name", "email", "emailVerified", "image"`,
          [crypto.randomUUID(), resolveAppleDisplayName(fullName || null), normalizedEmail, emailVerified, null, now, now]
        );
        user = createdUser.rows[0];
      }

      await pool.query(
        `INSERT INTO "account" (
          "id", "accountId", "providerId", "userId", "idToken", "accessToken", "refreshToken",
          "createdAt", "updatedAt"
        )
        VALUES ($1, $2, $3, $4, $5, NULL, NULL, $6, $7)
        ON CONFLICT ("providerId", "accountId") DO NOTHING`,
        [crypto.randomUUID(), appleUserId, 'apple', user.id, identityToken, new Date(), new Date()]
      );
    }

    const session = await createBetterAuthSession(user.id, req);

    res.json({
      token: session.token,
      session,
      user,
    });
  } catch (error) {
    console.error('[auth] Apple native token verification failed:', error instanceof Error ? error.message : error);
    res.status(401).json({ message: 'Invalid Apple identity token' });
  }
});

// Better Auth routes. Copy the Fetch response manually so generated apps never
// emit duplicate CORS headers through the Node adapter.
app.all('/api/auth/*', async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      setBetterAuthCorsHeaders(req, res);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        req.headers['access-control-request-headers'] || 'Content-Type, Authorization'
      );
      res.setHeader('Access-Control-Max-Age', '43200');
      res.status(204).end();
      return;
    }

    const body = await readRawBody(req);
    const response = await auth.handler(
      new Request(`${backendUrl.replace(/\/$/, '')}${req.originalUrl || req.url}`, {
        method: req.method,
        headers: toHeaders(req.headers as Record<string, string | string[] | undefined>),
        body,
      })
    );

    await sendBetterAuthResponse(req, res, response);
  } catch (error) {
    console.error('[auth] Better Auth request failed:', error);
    res.status(500).json({ message: 'Authentication request failed' });
  }
});

// Session helper route for frontend bootstrapping
app.get('/api/session', attachSession, (req, res) => {
  const authSession = (req as AuthRequest).authSession;
  res.json({
    session: authSession?.session ?? null,
    user: authSession?.user ?? null,
  });
});

// Example protected endpoint
app.get('/api/protected', attachSession, requireAuth, (req, res) => {
  const authSession = (req as AuthRequest).authSession;

  res.json({
    message: 'This is a protected endpoint',
    user: authSession.user,
    timestamp: new Date().toISOString(),
  });
});

let databaseStatus: 'initializing' | 'ready' | 'unavailable' = 'initializing';

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: databaseStatus });
});

app.get('/', (_req, res) => {
  res.json({ message: 'LaunchPulse backend boilerplate' });
});

// Catch-all route for SPA routing
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

export { app, pool, auth };

// Serve immediately: a missing or unreachable database must not keep the backend offline.
app.listen(port, '0.0.0.0', () => {
  console.log(`Server running on port ${port} and listening on 0.0.0.0`);
});

initializeDatabase()
  .then(() => {
    databaseStatus = 'ready';
  })
  .catch((error) => {
    databaseStatus = 'unavailable';
    console.error('Database initialization error (backend keeps running without a database):', error);
  });
