import type { FastifyPluginAsync } from "fastify";
import type { SearchCandidatesUseCase } from "../../application/search-candidates.usecase";
import type { RecommendTalentsUseCase } from "../../application/recommend-talents.usecase";

interface SearchQuery {
  q?: string;
  skills?: string | string[];
  location?: string;
  seniority?: string;
  page?: string;
  size?: string;
}

interface RecommendParams {
  id: string;
}

interface RecommendQuery {
  mode?: "fulltext" | "vector" | "hybrid";
  size?: string;
  title?: string;
  requirements?: string;
}

export function buildSearchRoutes(
  searchCandidatesUseCase: SearchCandidatesUseCase,
  recommendTalentsUseCase: RecommendTalentsUseCase,
): FastifyPluginAsync {
  return async (fastify) => {
    // GET /search/candidates
    fastify.get<{ Querystring: SearchQuery }>(
      "/search/candidates",
      {
        schema: {
          querystring: {
            type: "object",
            properties: {
              q: { type: "string" },
              skills: {
                oneOf: [
                  { type: "string" },
                  { type: "array", items: { type: "string" } },
                ],
              },
              location: { type: "string" },
              seniority: {
                type: "string",
                enum: [
                  "Intern",
                  "Junior",
                  "Mid",
                  "Senior",
                  "Lead",
                  "Principal",
                ],
              },
              page: { type: "string" },
              size: { type: "string" },
            },
          },
        },
      },
      async (req) => {
        const { q, skills, location, seniority, page, size } = req.query;
        const normalizedSkills = skills
          ? Array.isArray(skills)
            ? skills
            : [skills]
          : undefined;

        return searchCandidatesUseCase.execute({
          q,
          skills: normalizedSkills,
          location,
          seniority,
          page: page ? parseInt(page, 10) : 1,
          size: size ? parseInt(size, 10) : 20,
        });
      },
    );

    // GET /jobs/:id/recommendations
    fastify.get<{ Params: RecommendParams; Querystring: RecommendQuery }>(
      "/jobs/:id/recommendations",
      {
        schema: {
          params: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
        },
      },
      async (req) => {
        const { id } = req.params;
        const { mode, size, title, requirements } = req.query;

        const jobTitle = title ?? `Job ${id}`;

        return recommendTalentsUseCase.execute({
          jobId: id,
          jobTitle,
          jobRequirements: requirements,
          size: size ? parseInt(size, 10) : 20,
          mode,
        });
      },
    );
  };
}
