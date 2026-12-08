import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const month = z.number().int().min(1).max(12);
const months = z.array(month).default([]);

/**
 * One schema for every kind of organism. Birds are the first product; the same
 * fields describe a mammal, a dragonfly or a wildflower (for plants the
 * phenology rings can be relabelled, e.g. "in leaf", "flowering", "fruiting").
 */
export const speciesSchema = z.object({
  /**
   * `full`: a regular local bird with the complete page (three texts, places, recording, gallery).
   * `brief`: a scarcer or passing species with a short field note, one photograph and the data views.
   */
  tier: z.enum(['full', 'brief']).default('full'),
  group: z.enum(['bird', 'mammal', 'amphibian', 'reptile', 'fish', 'butterfly', 'dragonfly', 'insect', 'plant', 'fungus']).default('bird'),
  /** `introduced`: brought here by people and now living wild. */
  origin: z.enum(['native', 'introduced']).default('native'),
  /**
   * How likely a visitor is to meet it around Bernried, from 1 (everywhere) to 5 (rare). Normally worked out at
   * build time (lib/site.ts); set it here only where records plainly understate a species, such as bats and shrews.
   */
  commonness: z.number().int().min(1).max(5).optional(),
  names: z.object({
    en: z.string().min(2),
    de: z.string().min(2),
    deLiteral: z.string().optional(),
    deNote: z.string().optional(),
    dePronunciation: z.string().min(2),
    scientific: z.string().regex(/^[A-Z][a-z]+ [a-z-]+$/),
  }),
  taxonomy: z.object({
    kingdom: z.string(),
    class: z.string(),
    order: z.string(),
    family: z.string(),
    familyCommon: z.string(),
    genus: z.string(),
  }),
  habitats: z.array(z.enum(['lake', 'reed', 'park', 'forest', 'meadow', 'moor'])).min(1),
  status: z.enum(['resident', 'summer', 'winter', 'passage', 'vagrant']),
  statusNote: z.string(),
  size: z.object({
    lengthCm: z.tuple([z.number(), z.number()]),
    wingspanCm: z.tuple([z.number(), z.number()]).optional(),
  }),
  phenology: z.object({
    present: months.refine((m) => m.length > 0, 'present months required'),
    peak: months,
    breeding: months,
    voice: months,
    passage: months,
    labels: z.object({ breeding: z.string(), voice: z.string(), passage: z.string() }).partial().optional(),
  }),
  text: z.object({
    recognise: z.string().min(80).optional(),
    find: z.string().min(80).optional(),
    fact: z.string().min(60).optional(),
    /** The single field note of a brief entry: what it is, and when and where it turns up. */
    note: z.string().min(80).optional(),
  }),
  voiceNote: z.string().optional(),
  spots: z.array(z.object({ place: z.string(), note: z.string().min(10) })).default([]),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).min(2),
  media: z.object({
    /**
     * Slot for commissioned or photo-derived illustrated plates. Shown ahead of historical plates when present.
     * `src` is a path under public/. `sourcePhoto` credits the photograph an illustration was drawn from.
     */
    commissioned: z.array(z.object({
      src: z.string(),
      author: z.string().min(2),
      licence: z.string().min(2),
      caption: z.string().optional(),
      sourcePhoto: z.object({ author: z.string().min(2), licence: z.string().min(2), source: z.string().url() }).optional(),
    })).default([]),
  }).default({ commissioned: [] }),
}).superRefine((s, ctx) => {
  const need = (ok: unknown, path: (string | number)[], message: string) => { if (!ok) ctx.addIssue({ code: 'custom', path, message }); };
  if (s.tier === 'full') {
    need(s.text.recognise, ['text', 'recognise'], 'full entries need text.recognise');
    need(s.text.find, ['text', 'find'], 'full entries need text.find');
    need(s.text.fact, ['text', 'fact'], 'full entries need text.fact');
    need(s.spots.length, ['spots'], 'full entries need at least one local spot');
  } else {
    need(s.text.note, ['text', 'note'], 'brief entries need text.note');
  }
});

export type SpeciesData = z.infer<typeof speciesSchema>;

export const collections = {
  species: defineCollection({
    loader: glob({ pattern: '*.yaml', base: './src/content/species' }),
    schema: speciesSchema,
  }),
};
