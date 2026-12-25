#!/usr/bin/env node
'use strict';

// Prueba local autocontenida: genera un emisor RSA y un JWKS efímeros,
// firma tokens ficticios y comprueba el script de evidencia sanitizada.

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const jwt = require('jsonwebtoken');

const { validateAccessToken } = require('../utils/validateToken');

const SCRIPT = path.join(__dirname, 'validate-token-evidence.js');
const TENANT = '11111111-1111-4111-8111-111111111111';
const PUBLIC_CLIENT = '22222222-2222-4222-8222-222222222222';
const API_CLIENT = '33333333-3333-4333-8333-333333333333';
const USER_OID = '44444444-4444-4444-8444-444444444444';
const OTHER_CLIENT = '55555555-5555-4555-8555-555555555555';
const KID = 'kid-sentinel-p35';
const SCOPE = 'catalog.read.sentinel-p35';

function startJwksServer(jwk) {
  const server = http.createServer((req, res) => {
    if (req.url === `/${TENANT}/discovery/v2.0/keys`) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

function runNode(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function runValidation(env) {
  return runNode([SCRIPT], env);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertSanitized(text, token, forbidden) {
  const pieces = [token, ...token.split('.').filter((part) => part.length >= 8)];
  for (const piece of pieces) {
    assert(!text.includes(piece), 'la salida no debe contener el token ni sus segmentos');
  }
  assert(!text.includes('Bearer '), 'la salida no debe contener la cabecera Bearer');
  for (const value of [TENANT, PUBLIC_CLIENT, API_CLIENT, USER_OID, KID, SCOPE, ...forbidden]) {
    assert(!text.includes(value), `la salida no debe contener el identificador ${value}`);
  }
}

async function main() {
  assert.strictEqual(typeof validateAccessToken, 'function');

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = {
    ...publicKey.export({ format: 'jwk' }),
    kid: KID,
    alg: 'RS256',
    use: 'sig',
  };

  const { server, port } = await startJwksServer(jwk);
  const authority = `http://127.0.0.1:${port}`;
  const issuer = `${authority}/${TENANT}/v2.0`;
  const now = Math.floor(Date.now() / 1000);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'p35-token-test-'));

  const basePayload = {
    iss: issuer,
    aud: `api://${API_CLIENT}`,
    exp: now + 600,
    nbf: now - 10,
    iat: now,
    oid: USER_OID,
    azp: PUBLIC_CLIENT,
    scp: SCOPE,
  };

  function sign(payload, options = {}) {
    return jwt.sign(payload, privateKey, { algorithm: 'RS256', keyid: KID, ...options });
  }

  function b64url(value) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  async function runNegative(name, token, expectedCheck) {
    const negativeFile = path.join(tmpDir, `token-${name}.txt`);
    const negativeEvidenceFile = path.join(tmpDir, `evidence-${name}.json`);
    fs.writeFileSync(negativeFile, token, { mode: 0o600 });
    const run = await runValidation(baseEnv({
      TOKEN_FILE: negativeFile,
      EVIDENCE_OUT: negativeEvidenceFile,
    }));
    assert.strictEqual(run.code, 1, `${name}: ${run.stdout}${run.stderr}`);
    const evidence = readJson(negativeEvidenceFile);
    assert.strictEqual(evidence.result, 'FAIL', name);
    assert.strictEqual(evidence.checks[expectedCheck].status, 'FAIL', `${name}: ${expectedCheck}`);
    assertSanitized(
      run.stdout + run.stderr + JSON.stringify(evidence),
      token,
      [tmpDir]
    );
    return evidence;
  }

  function baseEnv(overrides = {}) {
    const env = {
      AZURE_AUTHORITY_HOST: authority,
      AZURE_TENANT_ID: TENANT,
      AZURE_CLIENT_ID: PUBLIC_CLIENT,
      AZURE_API_CLIENT_ID: API_CLIENT,
      API_AUDIENCE: `api://${API_CLIENT}`,
      TOKEN_FILE: path.join(tmpDir, 'token.txt'),
      EVIDENCE_OUT: path.join(tmpDir, 'evidence.json'),
      ACCESS_TOKEN: '',
    };
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) {
        delete env[key];
      } else {
        env[key] = value;
      }
    }
    return env;
  }

  try {
    const validToken = sign(basePayload);
    const tokenFile = path.join(tmpDir, 'token.txt');
    const evidenceFile = path.join(tmpDir, 'evidence.json');
    fs.writeFileSync(tokenFile, `${validToken}\n`, { mode: 0o600 });

    const fileRun = await runValidation(baseEnv());
    assert.strictEqual(fileRun.code, 0, fileRun.stdout + fileRun.stderr);
    const fileEvidenceText = fs.readFileSync(evidenceFile, 'utf8');
    const fileEvidence = readJson(evidenceFile);
    assert.strictEqual(fileEvidence.result, 'PASS');
    assert.strictEqual(fileEvidence.token_source, 'file');
    for (const [id, check] of Object.entries(fileEvidence.checks)) {
      assert.strictEqual(check.status, 'PASS', `check ${id}`);
    }
    assertSanitized(fileRun.stdout + fileRun.stderr + fileEvidenceText, validToken, [tmpDir]);

    const envRun = await runValidation(baseEnv({
      TOKEN_FILE: undefined,
      ACCESS_TOKEN: validToken,
      EVIDENCE_OUT: path.join(tmpDir, 'evidence-env.json'),
    }));
    assert.strictEqual(envRun.code, 0, envRun.stdout + envRun.stderr);
    const envEvidence = readJson(path.join(tmpDir, 'evidence-env.json'));
    assert.strictEqual(envEvidence.result, 'PASS');
    assert.strictEqual(envEvidence.token_source, 'environment');
    assertSanitized(envRun.stdout + envRun.stderr + JSON.stringify(envEvidence), validToken, [tmpDir]);

    const tamperedToken = `${validToken.slice(0, validToken.lastIndexOf('.') + 1)}AAAA`;
    const tamperedFile = path.join(tmpDir, 'token-tampered.txt');
    fs.writeFileSync(tamperedFile, tamperedToken, { mode: 0o600 });
    const tamperedEvidenceFile = path.join(tmpDir, 'evidence-tampered.json');
    const tamperedRun = await runValidation(baseEnv({
      TOKEN_FILE: tamperedFile,
      EVIDENCE_OUT: tamperedEvidenceFile,
    }));
    assert.strictEqual(tamperedRun.code, 1);
    const tamperedEvidence = readJson(tamperedEvidenceFile);
    assert.strictEqual(tamperedEvidence.result, 'FAIL');
    assert.strictEqual(tamperedEvidence.checks.signature_jwks.status, 'FAIL');
    assertSanitized(
      tamperedRun.stdout + tamperedRun.stderr + JSON.stringify(tamperedEvidence),
      tamperedToken,
      [tmpDir]
    );

    const expiredToken = sign({ ...basePayload, exp: now - 3600 });
    const expiredFile = path.join(tmpDir, 'token-expired.txt');
    fs.writeFileSync(expiredFile, expiredToken, { mode: 0o600 });
    const expiredEvidenceFile = path.join(tmpDir, 'evidence-expired.json');
    const expiredRun = await runValidation(baseEnv({
      TOKEN_FILE: expiredFile,
      EVIDENCE_OUT: expiredEvidenceFile,
    }));
    assert.strictEqual(expiredRun.code, 1);
    const expiredEvidence = readJson(expiredEvidenceFile);
    assert.strictEqual(expiredEvidence.result, 'FAIL');
    assert.strictEqual(expiredEvidence.checks.signature_jwks.status, 'PASS');
    assert.strictEqual(expiredEvidence.checks.expiration.status, 'FAIL');
    assertSanitized(
      expiredRun.stdout + expiredRun.stderr + JSON.stringify(expiredEvidence),
      expiredToken,
      [tmpDir]
    );

    const badIssuer = sign({ ...basePayload, iss: `${authority}/${OTHER_CLIENT}/v2.0` });
    const issuerEvidence = await runNegative('iss', badIssuer, 'issuer');
    assert.strictEqual(issuerEvidence.checks.signature_jwks.status, 'PASS');

    const badAudience = sign({ ...basePayload, aud: `api://${OTHER_CLIENT}` });
    const audienceEvidence = await runNegative('aud', badAudience, 'audience');
    assert.strictEqual(audienceEvidence.checks.signature_jwks.status, 'PASS');

    const futureNbf = sign({ ...basePayload, nbf: now + 3600 });
    const nbfEvidence = await runNegative('nbf', futureNbf, 'not_before');
    assert.strictEqual(nbfEvidence.checks.signature_jwks.status, 'PASS');

    const noneToken = `${b64url({ alg: 'none', typ: 'JWT', kid: KID })}.${b64url(basePayload)}.`;
    const noneEvidence = await runNegative('alg-none', noneToken, 'algorithm_rs256');
    assert.strictEqual(noneEvidence.error, 'token_header_invalid');

    const hsToken = jwt.sign(basePayload, 'not-the-private-key', {
      algorithm: 'HS256',
      keyid: KID,
    });
    const hsEvidence = await runNegative('alg-hs256', hsToken, 'algorithm_rs256');
    assert.strictEqual(hsEvidence.error, 'token_header_invalid');

    const noKidToken = jwt.sign(basePayload, privateKey, { algorithm: 'RS256' });
    const noKidEvidence = await runNegative('kid-missing', noKidToken, 'kid_present');
    assert.strictEqual(noKidEvidence.checks.algorithm_rs256.status, 'PASS');

    const middlewareCode = `
      const { validateAccessToken } = require(${JSON.stringify(path.join(__dirname, '../utils/validateToken'))});
      validateAccessToken(process.env.TEST_TOKEN)
        .then((payload) => {
          if (payload.oid !== process.env.TEST_OID) process.exit(3);
          console.log('ok');
        })
        .catch(() => process.exit(1));
    `;
    const middlewareEnv = {
      ...baseEnv(),
      AZURE_JWKS_URI: `${authority}/${TENANT}/discovery/v2.0/keys`,
      AZURE_ISSUER: issuer,
      VALID_ISSUERS: issuer,
      TEST_TOKEN: validToken,
      TEST_OID: USER_OID,
    };
    const middlewareOk = await runNode(['-e', middlewareCode], middlewareEnv);
    assert.strictEqual(middlewareOk.code, 0, middlewareOk.stdout + middlewareOk.stderr);

    async function assertMiddlewareRejects(name, token, envOverrides = {}) {
      const env = { ...middlewareEnv, TEST_TOKEN: token, ...envOverrides };
      for (const [key, value] of Object.entries(env)) {
        if (value === undefined) delete env[key];
      }
      const result = await runNode(['-e', middlewareCode], env);
      assert.strictEqual(result.code, 1, `${name}: ${result.stdout}${result.stderr}`);
    }

    const noOidToken = sign({ ...basePayload, oid: undefined });
    await assertMiddlewareRejects('oid-ausente', noOidToken);
    await assertMiddlewareRejects('azp-ajeno', sign({ ...basePayload, azp: OTHER_CLIENT }));
    await assertMiddlewareRejects('iss-ajeno', badIssuer);
    await assertMiddlewareRejects('aud-ajena', badAudience);
    await assertMiddlewareRejects('nbf-futuro', futureNbf);
    await assertMiddlewareRejects('alg-none', noneToken);
    await assertMiddlewareRejects('alg-hs256', hsToken);
    await assertMiddlewareRejects('kid-ausente', noKidToken);
    await assertMiddlewareRejects('sin-issuer', validToken, {
      AZURE_ISSUER: undefined,
      VALID_ISSUERS: undefined,
    });
    await assertMiddlewareRejects('issuer-common', validToken, {
      AZURE_ISSUER: 'https://login.microsoftonline.com/common/v2.0',
      VALID_ISSUERS: 'https://login.microsoftonline.com/common/v2.0',
    });
    await assertMiddlewareRejects('sin-jwks', validToken, { AZURE_JWKS_URI: undefined });
    await assertMiddlewareRejects('sin-audiencia', validToken, {
      API_AUDIENCE: undefined,
      AZURE_API_CLIENT_ID: undefined,
    });
    await assertMiddlewareRejects('sin-cliente-azp', validToken, { AZURE_CLIENT_ID: undefined });

    const claimsPayload = { ...basePayload, azp: OTHER_CLIENT };
    delete claimsPayload.oid;
    const claimsToken = sign(claimsPayload);
    const claimsFile = path.join(tmpDir, 'token-claims.txt');
    fs.writeFileSync(claimsFile, claimsToken, { mode: 0o600 });
    const claimsEvidenceFile = path.join(tmpDir, 'evidence-claims.json');
    const claimsRun = await runValidation(baseEnv({
      TOKEN_FILE: claimsFile,
      EVIDENCE_OUT: claimsEvidenceFile,
    }));
    assert.strictEqual(claimsRun.code, 1);
    const claimsEvidence = readJson(claimsEvidenceFile);
    assert.strictEqual(claimsEvidence.result, 'FAIL');
    assert.strictEqual(claimsEvidence.checks.oid.status, 'FAIL');
    assert.strictEqual(claimsEvidence.checks.azp.status, 'FAIL');
    assertSanitized(
      claimsRun.stdout + claimsRun.stderr + JSON.stringify(claimsEvidence),
      claimsToken,
      [tmpDir, OTHER_CLIENT]
    );

    const configEnv = baseEnv({ AZURE_TENANT_ID: 'common' });
    const configEvidenceFile = path.join(tmpDir, 'evidence-config.json');
    configEnv.EVIDENCE_OUT = configEvidenceFile;
    const configRun = await runValidation(configEnv);
    assert.strictEqual(configRun.code, 2);
    const configEvidence = readJson(configEvidenceFile);
    assert.strictEqual(configEvidence.result, 'FAIL');
    assert(configEvidence.invalid_variables.includes('AZURE_TENANT_ID'));
    assertSanitized(
      configRun.stdout + configRun.stderr + JSON.stringify(configEvidence),
      validToken,
      [tmpDir]
    );

    const placeholderCases = [
      ['tenant', { AZURE_TENANT_ID: '<tenant-id>' }, 'AZURE_TENANT_ID'],
      ['client', { AZURE_CLIENT_ID: '[client-id]' }, 'AZURE_CLIENT_ID'],
      ['api', { AZURE_API_CLIENT_ID: 'change-me' }, 'AZURE_API_CLIENT_ID'],
      ['aud', { API_AUDIENCE: 'api://<api-client-id>' }, 'API_AUDIENCE'],
    ];
    for (const [name, override, invalidVariable] of placeholderCases) {
      const placeholderEvidenceFile = path.join(tmpDir, `evidence-placeholder-${name}.json`);
      const placeholderRun = await runValidation(baseEnv({
        ...override,
        EVIDENCE_OUT: placeholderEvidenceFile,
      }));
      assert.strictEqual(placeholderRun.code, 2, name);
      const placeholderEvidence = readJson(placeholderEvidenceFile);
      assert.strictEqual(placeholderEvidence.result, 'FAIL', name);
      assert(
        placeholderEvidence.invalid_variables.includes(invalidVariable),
        `${name}: ${placeholderEvidence.invalid_variables.join(',')}`
      );
      assertSanitized(
        placeholderRun.stdout + placeholderRun.stderr + JSON.stringify(placeholderEvidence),
        validToken,
        [tmpDir]
      );
    }

    console.log('OK: validación de token con evidencia sanitizada');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
