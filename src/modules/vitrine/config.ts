// Public, read-only connection to the Vitrine Criativa Supabase project.
// The publishable key is browser-safe: it only allows the public catalog reads used here.
export const VITRINE_SUPABASE_URL = "https://wdcufpvlbisnqtvmbyso.supabase.co";
export const VITRINE_SUPABASE_PUBLISHABLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndkY3VmcHZsYmlzbnF0dm1ieXNvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2NjgzNDAsImV4cCI6MjEwMzI0NDM0MH0.EPtY-q8NEPDP-WJr5d5A3QdX54xrSmjCIK2xbrDpQiQ";
export const VITRINE_STORE_BASE_URL = "https://vitrine.meellcriativa.workers.dev";
export const VITRINE_PRODUCT_COLUMNS = [
  "id",
  "name",
  "description",
  "price",
  "sale_price",
  "images",
  "price_options",
  "product_type",
  "digital_instructions",
  "additional_info",
  "available",
  "position",
  "category_id",
].join(",");
