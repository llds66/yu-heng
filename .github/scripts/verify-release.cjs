// 按 NSH 0.8.0 的完整应用更新格式校验清单和发布文件。
const { readFileSync, statSync } = require('node:fs');
const { createHash, createPublicKey, verify } = require('node:crypto');
const { join } = require('node:path');

const out = process.argv[2];
if (!out) throw new Error('缺少发布产物目录');
const config = JSON.parse(readFileSync('nsh.json', 'utf8'));
const version = process.env.APP_VERSION;
const repo = process.env.GITHUB_REPOSITORY;
const tag = process.env.GITHUB_REF_NAME;
const archiveName = `Yuheng-${version}-windows-x86_64.zip`;
const archive = join(out, archiveName);
const manifestBytes = readFileSync(join(out, 'latest.json'));
const signature = Buffer.from(readFileSync(join(out, 'latest.json.sig'), 'utf8').trim(), 'base64');
const publicBytes = Buffer.from(config.updater.publicKey, 'base64');
if (publicBytes.length !== 32 || signature.length !== 64) throw new Error('公钥或签名格式无效');

// NSH 在清单原始字节前加入域分隔符，再验证 Ed25519 签名。
const publicKey = createPublicKey({
  key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), publicBytes]),
  format: 'der',
  type: 'spki',
});
const signedBytes = Buffer.concat([Buffer.from('nsh-updater-manifest\0'), manifestBytes]);
if (!verify(null, signedBytes, publicKey, signature)) throw new Error('更新清单签名无效');

const manifest = JSON.parse(manifestBytes.toString('utf8'));
const asset = manifest.platforms?.['windows-x86_64'];
const expectedUrl = `https://github.com/${repo}/releases/download/${tag}/${archiveName}`;
const archiveBytes = readFileSync(archive);
const hash = createHash('sha256').update(archiveBytes).digest('hex');
if (version !== config.version || tag !== `v${version}` || manifest.version !== version || manifest.id !== config.id) throw new Error('应用或清单版本、ID 不一致');
if (!asset || asset.url !== expectedUrl || asset.sha256 !== hash || asset.size !== archiveBytes.length) throw new Error('更新包地址、SHA-256 或大小不一致');
for (const name of ['Yuheng-setup.exe', archiveName, 'latest.json', 'latest.json.sig']) {
  if (!statSync(join(out, name)).isFile() || statSync(join(out, name)).size === 0) throw new Error(`产物为空：${name}`);
}
console.log('发布产物、版本、SHA-256 和更新清单签名验证通过');
