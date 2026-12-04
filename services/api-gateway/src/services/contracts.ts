export interface DomainsService {
  list(): Promise<unknown>;
  get(id: string): Promise<unknown | null>;
}

export interface RuntimeService {
  status(): Promise<Response>;
  health(): Promise<Response>;
}

export interface ArchitectService {
  topology(): Promise<Response>;
}

export interface GatewayServices {
  createSportsMatch?(match: { league: string; homeTeam: string; awayTeam: string }): Promise<unknown>;
  domains: DomainsService;
  runtime: RuntimeService;
  architect: ArchitectService;
  knowledge?: { search(): Promise<Response>; sources(): Promise<Response> };
  icvs?: KernelICVService;
  events?: KernelEventService;
  messages?: KernelMessageService;
  simulations?: SimulationService;
  provenance?: ProvenanceService;
  provenanceEvents?: ProvenanceEventService;
  assets?: AssetService;
}

export interface KernelICVService {
  list(): Promise<unknown>;
  get(id: string): Promise<unknown>;
  start(id: string): Promise<unknown>;
  stop(id: string): Promise<unknown>;
  restart(id: string): Promise<unknown>;
}

export interface KernelEventService {
  publish(event: import("../../../../max-core/events/EventBus.js").KernelEvent): Promise<unknown>;
}

export interface KernelMessageService {
  send(message: import("../../../../max-core/messages/MessageRouter.js").KernelMessage): Promise<unknown>;
}

export interface SimulationService {
  list(): Promise<unknown>;
  create(modelId: string): Promise<unknown>;
  get(id: string): Promise<unknown>;
  advance(id: string, inputs: Record<string, unknown>): Promise<unknown>;
  replay(id: string): Promise<unknown>;
}

export interface ProvenanceService {
  get(id: string): Promise<unknown>;
  verify(id: string): Promise<unknown>;
}

export interface ProvenanceEventService {
  list(): Promise<unknown>;
  get(id: string): Promise<unknown | null>;
}

export interface AssetService {
  list(): Promise<unknown>;
  create(data: Record<string, unknown>): Promise<unknown>;
}
