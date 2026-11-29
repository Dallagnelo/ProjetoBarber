export const PRODUCT_BUCKET = "products";

/** URL publica da foto do produto no Supabase Storage */
export function productImageUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PRODUCT_BUCKET}/${path}`;
}
