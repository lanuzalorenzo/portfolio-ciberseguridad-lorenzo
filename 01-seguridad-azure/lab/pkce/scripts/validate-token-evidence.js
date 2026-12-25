#!/usr/bin/env node
'use strict';

// Valida un access token de Entra ID contra el JWKS del tenant y guarda
// una evidencia JSON sanitizada. No imprime el token ni sus claims crudos.

const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

require('dotenv').config({
  path: path.resolve(__dirname, '..', '.env'),
  quiet: true,
});

const SCHEMA = 'token-validation-evidence/v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED_TENANTS = new Set(['common', 'organizations', 'consumers']);
const REQUIRED_CHECKS = [
  'algorithm_rs256',
  'kid_present',
  'signature_jwks',
  'issuer',
  'audience',
  'expiration',
  'not_before',
  'oid',
  'azp',
];

function hasPlaceholder(value) {
  return /[<>]/.test(value) || /^\[.*\]$/.test(value) || /^change[-_ ]?me$/i.test(value);
}

function emptyChecks(detail) {
  return Object.fromEntries(
    REQUIRED_CHECKS.map((id) => [id, { status: 'NOT_RUN', detail }])
  );
}

function loadConfig() {
  const errors = [];

  const tenant = (process.env.AZURE_TENANT_ID || '').trim();
  if (
    !tenant ||
    hasPlaceholder(tenant) ||
    !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(tenant) ||
    RESERVED_TENANTS.has(tenant.toLowerCase())
  ) {
    errors.push('AZURE_TENANT_ID');
  }

  const expectedAzp = (process.env.AZURE_CLIENT_ID || '').trim();
  if (!expectedAzp || hasPlaceholder(expectedAzp) || !UUID_RE.test(expectedAzp)) {
    errors.push('AZURE_CLIENT_ID');
  }

  const apiClientId = (process.env.AZURE_API_CLIENT_ID || '').trim();
  if (apiClientId && (hasPlaceholder(apiClientId) || !UUID_RE.test(apiClientId))) {
    errors.push('AZURE_API_CLIENT_ID');
  }

  const apiAudience = (process.env.API_AUDIENCE || '').trim();
  if (apiAudience && (hasPlaceholder(apiAudience) || /\s/.test(apiAudience))) {
    errors.push('API_AUDIENCE');
  }

  const expectedAudiences = [...new Set([
    ...(apiAudience && !errors.includes('API_AUDIENCE') ? [apiAudience] : []),
    ...(apiClientId && !errors.includes('AZURE_API_CLIENT_ID')
      ? [apiClientId, `api://${apiClientId}`]
      : []),
  ])];
  if (expectedAudiences.length === 0) {
    errors.push('AZURE_API_CLIENT_ID/API_AUDIENCE');
  }

  const authority = (process.env.AZURE_AUTHORITY_HOST || 'https://login.microsoftonline.com')
    .trim()
    .replace(/\/+$/, '');
  let authorityUrl = null;
  try {
    authorityUrl = new URL(authority);
  } catch {
    errors.push('AZURE_AUTHORITY_HOST');
  }
  if (authorityUrl) {
    const isLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(authorityUrl.hostname);
    const protocolOk = authorityUrl.protocol === 'https:' || (authorityUrl.protocol === 'http:' && isLocal);
    const cleanUrl = !authorityUrl.username && !authorityUrl.password && !authorityUrl.search && !authorityUrl.hash;
    if (!protocolOk || !cleanUrl) {
      errors.push('AZURE_AUTHORITY_HOST');
    }
  }

  const evidenceOut = (process.env.EVIDENCE_OUT || '').trim();
  if (!evidenceOut) {
    errors.push('EVIDENCE_OUT');
  }

  const tokenFile = (process.env.TOKEN_FILE || '').trim();
  const envToken = (process.env.ACCESS_TOKEN || '').trim();
  if (!tokenFile && !envToken) {
    errors.push('TOKEN_FILE/ACCESS_TOKEN');
  }
  if (tokenFile && envToken) {
    errors.push('TOKEN_FILE_OR_ACCESS_TOKEN');
  }
  if (tokenFile && evidenceOut && path.resolve(tokenFile) === path.resolve(evidenceOut)) {
    errors.push('EVIDENCE_OUT_MUST_DIFFER_FROM_TOKEN_FILE');
  }

  if (errors.length > 0) {
    return { errors: [...new Set(errors)] };
  }

  const authorityKind = authorityUrl.hostname === 'login.microsoftonline.com'
    ? 'entra-id'
    : 'custom-test-authority';

  return {
    tenant,
    authority,
    authorityKind,
    issuer: `${authority}/${tenant}/v2.0`,
    jwksUri: `${authority}/${tenant}/discovery/v2.0/keys`,
    expectedAzp,
    expectedAudiences,
    tokenFile: tokenFile || null,
    evidenceOut,
  };
}

function normalizeToken(raw) {
  return String(raw || '').trim().replace(/^Bearer\s+/i, '').trim();
}

function readToken(config) {
  if (config.tokenFile) {
    try {
      return { token: normalizeToken(fs.readFileSync(config.tokenFile, 'utf8')), source: 'file' };
    } catch {
      return { error: 'token_file_unreadable' };
    }
  }
  return { token: normalizeToken(process.env.ACCESS_TOKEN || ''), source: 'environment' };
}

function getSigningKey(jwksUri, kid) {
  const client = jwksClient({
    jwksUri,
    cache: true,
    cacheMaxEntries: 5,
    rateLimit: true,
    jwksRequestsPerMinute: 10,
    timeout: 10000,
  });

  return new Promise((resolve, reject) => {
    client.getSigningKey(kid, (error, key) => {
      if (error) {
        reject(error);
        return;
      }
      const signingKey = key && (key.publicKey || key.rsaPublicKey);
      if (!signingKey) {
        reject(new Error('missing_key'));
        return;
      }
      resolve(signingKey);
    });
  });
}

async function validateToken(config, token, source) {
  const checks = emptyChecks('not_evaluated');
  const evidence = {
    schema: SCHEMA,
    executed_at: new Date().toISOString(),
    result: 'FAIL',
    token_source: source,
    validation: {
      authority: config.authorityKind,
      clock_skew_seconds: 0,
    },
    checks,
    lifetime: {
      expires_at_utc: null,
      not_before_utc: null,
    },
  };

  if (!token) {
    evidence.error = 'token_empty';
    return evidence;
  }

  let decoded = null;
  try {
    decoded = jwt.decode(token, { complete: true });
  } catch {
    decoded = null;
  }

  if (
    !decoded ||
    typeof decoded !== 'object' ||
    !decoded.header ||
    typeof decoded.header !== 'object' ||
    !decoded.payload ||
    typeof decoded.payload !== 'object'
  ) {
    evidence.error = 'token_malformed';
    return evidence;
  }

  const { header } = decoded;
  checks.algorithm_rs256 = header.alg === 'RS256'
    ? { status: 'PASS', detail: 'rs256' }
    : { status: 'FAIL', detail: 'unsupported_algorithm' };
  checks.kid_present = typeof header.kid === 'string' && header.kid.trim().length > 0
    ? { status: 'PASS', detail: 'present' }
    : { status: 'FAIL', detail: 'missing' };

  if (checks.algorithm_rs256.status !== 'PASS' || checks.kid_present.status !== 'PASS') {
    evidence.error = 'token_header_invalid';
    return evidence;
  }

  let signingKey;
  try {
    signingKey = await getSigningKey(config.jwksUri, header.kid);
  } catch {
    checks.signature_jwks = { status: 'FAIL', detail: 'jwks_or_key_unavailable' };
    evidence.error = 'jwks_unavailable';
    return evidence;
  }

  let payload;
  try {
    payload = jwt.verify(token, signingKey, {
      algorithms: ['RS256'],
      ignoreExpiration: true,
      ignoreNotBefore: true,
    });
  } catch {
    checks.signature_jwks = { status: 'FAIL', detail: 'invalid_signature' };
    evidence.error = 'signature_invalid';
    return evidence;
  }

  if (!payload || typeof payload !== 'object') {
    checks.signature_jwks = { status: 'FAIL', detail: 'invalid_payload' };
    evidence.error = 'signature_invalid';
    return evidence;
  }
  checks.signature_jwks = { status: 'PASS', detail: 'verified' };

  const now = Math.floor(Date.now() / 1000);

  const issuerOk = typeof payload.iss === 'string' && payload.iss === config.issuer;
  checks.issuer = issuerOk
    ? { status: 'PASS', detail: 'match' }
    : { status: 'FAIL', detail: 'mismatch' };

  const audienceList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const audienceOk = audienceList.some(
    (aud) => typeof aud === 'string' && config.expectedAudiences.includes(aud)
  );
  checks.audience = audienceOk
    ? { status: 'PASS', detail: 'match' }
    : { status: 'FAIL', detail: 'mismatch' };

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    checks.expiration = { status: 'FAIL', detail: 'missing_or_invalid' };
  } else {
    evidence.lifetime.expires_at_utc = new Date(payload.exp * 1000).toISOString();
    checks.expiration = payload.exp > now
      ? { status: 'PASS', detail: 'valid' }
      : { status: 'FAIL', detail: 'expired' };
  }

  if (payload.nbf === undefined) {
    checks.not_before = { status: 'PASS', detail: 'not_present' };
  } else if (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf)) {
    checks.not_before = { status: 'FAIL', detail: 'invalid' };
  } else {
    evidence.lifetime.not_before_utc = new Date(payload.nbf * 1000).toISOString();
    checks.not_before = payload.nbf <= now
      ? { status: 'PASS', detail: 'valid' }
      : { status: 'FAIL', detail: 'not_yet_valid' };
  }

  checks.oid = typeof payload.oid === 'string' && UUID_RE.test(payload.oid)
    ? { status: 'PASS', detail: 'present_uuid' }
    : { status: 'FAIL', detail: 'missing_or_invalid' };

  checks.azp = typeof payload.azp === 'string' && payload.azp === config.expectedAzp
    ? { status: 'PASS', detail: 'match' }
    : { status: 'FAIL', detail: 'missing_or_mismatch' };

  const failedChecks = REQUIRED_CHECKS.filter((id) => checks[id].status !== 'PASS');
  evidence.result = failedChecks.length === 0 ? 'PASS' : 'FAIL';
  if (failedChecks.length > 0) {
    evidence.failed_checks = failedChecks;
  }

  return evidence;
}

function writeEvidence(outPath, evidence) {
  const resolved = path.resolve(outPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
}

function printSummary(evidence, invalidVariables) {
  console.log(`Resultado: ${evidence.result}`);
  if (evidence.checks) {
    const summary = REQUIRED_CHECKS
      .map((id) => `${id}=${evidence.checks[id] ? evidence.checks[id].status : 'NOT_RUN'}`)
      .join(' ');
    console.log(summary);
  }
  if (invalidVariables && invalidVariables.length > 0) {
    console.log(`Variables no válidas: ${invalidVariables.join(', ')}`);
  }
  if (evidence.error) {
    console.log(`Error: ${evidence.error}`);
  }
}

async function main() {
  const config = loadConfig();

  if (config.errors) {
    const evidence = {
      schema: SCHEMA,
      executed_at: new Date().toISOString(),
      result: 'FAIL',
      token_source: 'unknown',
      error: 'invalid_configuration',
      invalid_variables: config.errors,
      checks: emptyChecks('configuration_invalid'),
      lifetime: {
        expires_at_utc: null,
        not_before_utc: null,
      },
    };
    const evidenceOut = (process.env.EVIDENCE_OUT || '').trim();
    const skipWrite = config.errors.includes('EVIDENCE_OUT_MUST_DIFFER_FROM_TOKEN_FILE');
    if (evidenceOut && !skipWrite) {
      try {
        writeEvidence(evidenceOut, evidence);
      } catch {
        console.log('No se pudo escribir el fichero de evidencia.');
      }
    }
    printSummary(evidence, config.errors);
    process.exitCode = 2;
    return;
  }

  const tokenInput = readToken(config);
  if (tokenInput.error) {
    const evidence = {
      schema: SCHEMA,
      executed_at: new Date().toISOString(),
      result: 'FAIL',
      token_source: 'file',
      error: tokenInput.error,
      checks: emptyChecks('token_input_unavailable'),
      lifetime: {
        expires_at_utc: null,
        not_before_utc: null,
      },
    };
    try {
      writeEvidence(config.evidenceOut, evidence);
    } catch {
      console.log('No se pudo escribir el fichero de evidencia.');
    }
    printSummary(evidence);
    process.exitCode = 2;
    return;
  }

  const evidence = await validateToken(config, tokenInput.token, tokenInput.source);
  try {
    writeEvidence(config.evidenceOut, evidence);
  } catch {
    console.log('No se pudo escribir el fichero de evidencia.');
    printSummary(evidence);
    process.exitCode = 2;
    return;
  }

  printSummary(evidence);
  console.log('Evidencia sanitizada escrita en EVIDENCE_OUT.');
  process.exitCode = evidence.result === 'PASS' ? 0 : 1;
}

main().catch(() => {
  console.error('Error inesperado durante la validación.');
  process.exitCode = 2;
});
