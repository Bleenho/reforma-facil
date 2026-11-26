import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Armazenamento privado de arquivos (fotos). Nunca há URL pública: o acesso
 * sai só por URL assinada curta (R2) ou pela rota do app que confere o papel.
 */
export interface ObjectStorage {
  readonly kind: "r2" | "local" | "memory";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  /** URL assinada de leitura, curta. null quando o armazenamento não tem (local/memória). */
  signedUrl(key: string, seconds: number): Promise<string | null>;
  delete(key: string): Promise<void>;
}

export class R2Storage implements ObjectStorage {
  readonly kind = "r2";
  private readonly client: S3Client;

  constructor(
    private readonly bucket: string,
    config: { endpoint: string; accessKeyId: string; secretAccessKey: string },
  ) {
    this.client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      forcePathStyle: true,
    });
  }

  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async get(key: string) {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return null;
      return {
        body: Buffer.from(bytes),
        contentType: res.ContentType ?? "application/octet-stream",
      };
    } catch {
      return null;
    }
  }

  async signedUrl(key: string, seconds: number) {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: seconds,
    });
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

/** Só desenvolvimento: arquivos numa pasta local fora do Git. */
export class LocalStorage implements ObjectStorage {
  readonly kind = "local";
  private readonly root: string;

  constructor(dir: string) {
    this.root = resolve(dir);
  }

  private pathOf(key: string) {
    const full = resolve(join(this.root, key));
    if (!full.startsWith(this.root + sep)) throw new Error("Chave inválida.");
    return full;
  }

  async put(key: string, body: Buffer, contentType: string) {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    await writeFile(`${path}.type`, contentType);
  }

  async get(key: string) {
    try {
      const path = this.pathOf(key);
      return { body: await readFile(path), contentType: await readFile(`${path}.type`, "utf8") };
    } catch {
      return null;
    }
  }

  async signedUrl() {
    return null;
  }

  async delete() {
    // Desenvolvimento: não precisa apagar.
  }
}

/** Testes: em memória. */
export class MemoryStorage implements ObjectStorage {
  readonly kind = "memory";
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  async put(key: string, body: Buffer, contentType: string) {
    this.objects.set(key, { body, contentType });
  }
  async get(key: string) {
    return this.objects.get(key) ?? null;
  }
  async signedUrl() {
    return null;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}

let storage: ObjectStorage | undefined;

/**
 * R2 quando as variáveis existem; em produção sem elas, falha. Em teste,
 * memória; em desenvolvimento sem R2, pasta local `.dev-uploads`.
 */
export function getStorage(): ObjectStorage {
  if (storage) return storage;
  const env = process.env;
  const hasR2 =
    env.R2_BUCKET &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    (env.R2_ENDPOINT || env.R2_ACCOUNT_ID);
  if (env.NODE_ENV === "test") {
    storage = new MemoryStorage();
  } else if (hasR2) {
    storage = new R2Storage(env.R2_BUCKET!, {
      endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    });
  } else if (env.NODE_ENV === "production") {
    throw new Error(
      "R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY e R2_ACCOUNT_ID são obrigatórias em produção.",
    );
  } else {
    storage = new LocalStorage(env.DEV_UPLOADS_DIR ?? ".dev-uploads");
  }
  return storage;
}

export function setStorageForTests(next: ObjectStorage | undefined) {
  storage = next;
}
