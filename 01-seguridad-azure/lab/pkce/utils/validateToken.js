const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED_TENANT_RE = /\/(common|organizations|consumers)(?:\/|$)/i;

let jwksClientCache = { uri: null, client: null };

function getExpectedIssuers() {
  const raw = (process.env.VALID_ISSUERS || process.env.AZURE_ISSUER || '').trim();
  if (!raw) {
    return [];
  }
  return raw.split(',').map((issuer) => issuer.trim()).filter(Boolean);
}

function getExpectedAudiences() {
  const audiences = [];
  const apiAudience = (process.env.API_AUDIENCE || '').trim();
  if (apiAudience) {
    audiences.push(apiAudience);
  }

  const apiClientId = (process.env.AZURE_API_CLIENT_ID || '').trim();
  if (apiClientId) {
    audiences.push(apiClientId);
    if (UUID_RE.test(apiClientId)) {
      audiences.push(`api://${apiClientId}`);
    }
  }

  return [...new Set(audiences)];
}

function getJwksClient() {
  const jwksUri = (process.env.AZURE_JWKS_URI || '').trim();
  if (!jwksUri) {
    throw new Error('Configuración incompleta: falta AZURE_JWKS_URI.');
  }

  let url;
  try {
    url = new URL(jwksUri);
  } catch {
    throw new Error('Configuración no válida: AZURE_JWKS_URI no es una URL.');
  }

  const isLocal = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname);
  const protocolOk = url.protocol === 'https:' || (url.protocol === 'http:' && isLocal);
  const cleanUrl = !url.username && !url.password && !url.search && !url.hash;
  if (!protocolOk || !cleanUrl) {
    throw new Error('Configuración no válida: AZURE_JWKS_URI debe usar HTTPS y no llevar credenciales, query ni fragmento.');
  }
  if (RESERVED_TENANT_RE.test(url.pathname)) {
    throw new Error('Configuración no válida: AZURE_JWKS_URI no puede apuntar a common, organizations ni consumers.');
  }

  if (jwksClientCache.uri !== jwksUri) {
    jwksClientCache = {
      uri: jwksUri,
      client: jwksClient({
        jwksUri,
        cache: true,
        cacheMaxEntries: 5,
        rateLimit: true,
        jwksRequestsPerMinute: 10,
      }),
    };
  }
  return jwksClientCache.client;
}

function getSigningKey(kid) {
  return new Promise((resolve, reject) => {
    getJwksClient().getSigningKey(kid, (error, key) => {
      if (error) {
        reject(new Error('No se pudo obtener la clave pública del JWKS.'));
        return;
      }

      const signingKey = key?.publicKey || key?.rsaPublicKey;
      if (!signingKey) {
        reject(new Error('No se pudo obtener la clave pública del JWKS.'));
        return;
      }

      resolve(signingKey);
    });
  });
}

function decodeTokenWithoutVerification(token) {
  try {
    return jwt.decode(token, { complete: true });
  } catch {
    return null;
  }
}

async function validateAccessToken(token) {
  if (!token) {
    throw new Error('Falta el token Bearer en la cabecera Authorization.');
  }

  const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
  if (!cleanToken) {
    throw new Error('El token Bearer está vacío.');
  }

  const decodedHeader = decodeTokenWithoutVerification(cleanToken);
  if (!decodedHeader || !decodedHeader.header || !decodedHeader.header.kid) {
    throw new Error('El JWT no tiene un header válido o no incluye kid.');
  }

  const payload = jwt.decode(cleanToken);
  if (!payload || typeof payload !== 'object') {
    throw new Error('El JWT no tiene payload válido.');
  }

  if (typeof payload.exp !== 'number' && typeof payload.exp !== 'string') {
    throw new Error('El token JWT no incluye el claim exp.');
  }

  if (typeof payload.nbf !== 'number' && typeof payload.nbf !== 'string') {
    throw new Error('El token JWT no incluye el claim nbf.');
  }

  const expectedIssuers = getExpectedIssuers();
  if (expectedIssuers.length === 0) {
    throw new Error('Configuración incompleta: falta AZURE_ISSUER o VALID_ISSUERS.');
  }
  if (expectedIssuers.some((issuer) => RESERVED_TENANT_RE.test(issuer))) {
    throw new Error('Configuración no válida: el emisor no puede ser common, organizations ni consumers.');
  }

  const expectedAudiences = getExpectedAudiences();
  if (expectedAudiences.length === 0) {
    throw new Error('Configuración incompleta: falta API_AUDIENCE o AZURE_API_CLIENT_ID.');
  }

  if (payload.aud === undefined || payload.aud === null) {
    throw new Error('El token JWT no incluye el claim aud.');
  }

  const audienceList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const isAudienceValid = audienceList.some((aud) => expectedAudiences.includes(aud));
  if (!isAudienceValid) {
    throw new Error('El token JWT no fue emitido para esta API.');
  }

  if (!expectedIssuers.includes(payload.iss)) {
    throw new Error('El emisor del token JWT no es válido.');
  }

  if (typeof payload.oid !== 'string' || !UUID_RE.test(payload.oid)) {
    throw new Error('El token JWT no incluye un claim oid válido.');
  }

  const expectedAzp = (process.env.AZURE_CLIENT_ID || '').trim();
  if (!expectedAzp) {
    throw new Error('Falta configurar AZURE_CLIENT_ID para validar el claim azp.');
  }
  if (typeof payload.azp !== 'string' || payload.azp !== expectedAzp) {
    throw new Error('El claim azp del token JWT no coincide con el cliente esperado.');
  }

  const signingKey = await getSigningKey(decodedHeader.header.kid);

  return new Promise((resolve, reject) => {
    jwt.verify(
      cleanToken,
      signingKey,
      {
        algorithms: ['RS256'],
        issuer: expectedIssuers,
        audience: expectedAudiences,
      },
      (error, verifiedToken) => {
        if (error) {
          reject(new Error('La firma o los claims del JWT no son válidos.'));
          return;
        }

        resolve(verifiedToken);
      }
    );
  });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  validateAccessToken(authHeader)
    .then((decoded) => {
      req.user = decoded;
      next();
    })
    .catch(() => {
      res.status(401).json({
        ok: false,
        message: 'Token no válido o caducado.',
      });
    });
}

module.exports = {
  validateAccessToken,
  authMiddleware,
  getExpectedIssuers,
  getExpectedAudiences,
};
