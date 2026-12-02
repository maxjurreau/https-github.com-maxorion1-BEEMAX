import type { Product } from "./types";

export interface ProductRepository {
  list(query?: string, category?: string, featured?: boolean, author?: string, difficulty?: string, tag?: string): Promise<Product[]>;
  get(id: string): Promise<Product | null>;
  create(product: Product): Promise<void>;
  update(product: Product): Promise<void>;
}

type Row = Omit<Product, "price" | "featured" | "tags"> & { priceMinor: number; featured: number; tags: string };
const columns = `id,slug,title,category,description,short_description AS shortDescription,
  price_minor AS priceMinor,currency,status,featured,tags,image_url AS imageUrl,author,difficulty,estimated_value AS estimatedValue,created_at AS createdAt,updated_at AS updatedAt`;
const product = ({ priceMinor, featured, tags, ...rest }: Row): Product =>
  ({ ...rest, price: priceMinor / currencyScale(rest.currency), featured: featured === 1, tags: JSON.parse(tags) as string[] });

export class D1ProductRepository implements ProductRepository {
  constructor(private readonly db: D1Database) {}
  async list(query = "", category = "", featured = false, author = "", difficulty = "", tag = ""): Promise<Product[]> {
    const rows = await this.db.prepare(
      `SELECT ${columns} FROM marketplace_products WHERE status='published'
       AND (instr(lower(title),lower(?)) > 0 OR instr(lower(description),lower(?)) > 0
            OR instr(lower(tags),lower(?)) > 0 OR instr(lower(coalesce(author,'')),lower(?)) > 0
            OR instr(lower(category),lower(?)) > 0)
       AND (? = '' OR lower(category) = lower(?)) AND (? = 0 OR featured = 1)
       AND (? = '' OR lower(coalesce(author,'')) = lower(?))
       AND (? = '' OR difficulty = ?)
       AND (? = '' OR EXISTS (SELECT 1 FROM json_each(tags) WHERE lower(value) = lower(?)))
       ORDER BY featured DESC,title,id LIMIT 100`,
    ).bind(query, query, query, query, query, category, category, featured ? 1 : 0, author, author, difficulty, difficulty, tag, tag).all<Row>();
    return rows.results.map(product);
  }
  async get(id: string): Promise<Product | null> {
    const row = await this.db.prepare(
      `SELECT ${columns} FROM marketplace_products WHERE status='published' AND (id=? OR slug=?) LIMIT 1`,
    ).bind(id, id).first<Row>();
    return row ? product(row) : null;
  }
  async create(p: Product): Promise<void> {
    await this.db.prepare(
      `INSERT INTO marketplace_products(id,slug,title,category,description,short_description,price_minor,currency,status,featured,tags,image_url,author,difficulty,estimated_value,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).bind(p.id, p.slug, p.title, p.category, p.description, p.shortDescription, toMinor(p.price, p.currency), p.currency, p.status, Number(p.featured), JSON.stringify(p.tags ?? []), p.imageUrl ?? null, p.author ?? null, p.difficulty ?? null, p.estimatedValue ?? null, p.createdAt, p.updatedAt).run();
  }
  async update(p: Product): Promise<void> {
    await this.db.prepare(
      `UPDATE marketplace_products SET slug=?,title=?,category=?,description=?,short_description=?,price_minor=?,currency=?,status=?,featured=?,tags=?,image_url=?,author=?,difficulty=?,estimated_value=?,updated_at=? WHERE id=?`,
    ).bind(p.slug, p.title, p.category, p.description, p.shortDescription, toMinor(p.price, p.currency), p.currency, p.status, Number(p.featured), JSON.stringify(p.tags ?? []), p.imageUrl ?? null, p.author ?? null, p.difficulty ?? null, p.estimatedValue ?? null, p.updatedAt, p.id).run();
  }
}

function currencyScale(currency: string): number {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
  if (digits === undefined) throw new Error("Currency precision is unavailable");
  return 10 ** digits;
}
function toMinor(value: number, currency: string): number {
  const scaled = value * currencyScale(currency);
  const minor = Math.round(scaled);
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(minor) || Math.abs(scaled - minor) > 1e-6)
    throw new Error("Invalid currency amount");
  return minor;
}
