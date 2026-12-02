export interface Product {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  shortDescription: string;
  price: number;
  currency: string;
  status: "draft" | "published";
  featured: boolean;
  tags?: string[];
  imageUrl?: string | null;
  author?: string | null;
  difficulty?: "beginner" | "intermediate" | "advanced" | null;
  estimatedValue?: number | null;
  createdAt: string;
  updatedAt: string;
}
