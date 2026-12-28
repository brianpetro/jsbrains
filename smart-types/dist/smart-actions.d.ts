/**
 * Schema type names can include a nullable alternative. Each named property
 * has its own schema, description and default. Additional keywords are allowed.
 */
export type JsonSchemaObject = {
    type?: string | string[];
    properties?: {
        [x: string]: JsonSchemaObject;
    };
    required?: string[];
    description?: string;
    default?: unknown;
    [keyword: string]: unknown;
};
/**
 * Schema type names can include a nullable alternative. Each named property
 * has its own schema, description and default. Additional keywords are allowed.
 *
 * @typedef {{
 *   type?: string|string[],
 *   properties?: Object.<string, JsonSchemaObject>,
 *   required?: string[],
 *   description?: string,
 *   default?: unknown,
 *   [keyword: string]: unknown
 * }} JsonSchemaObject
 */
export const JsonSchemaObject: {};
export type OpenApiParameter = {
    /**
     * - Parameter name.
     */
    name: string;
    /**
     * - Parameter schema.
     */
    schema?: JsonSchemaObject;
    /**
     * - Whether the parameter is required.
     */
    required?: boolean;
    /**
     * - Parameter description.
     */
    description?: string;
};
/**
 * @typedef {Object} OpenApiParameter
 * @property {string} name - Parameter name.
 * @property {JsonSchemaObject} [schema] - Parameter schema.
 * @property {boolean} [required] - Whether the parameter is required.
 * @property {string} [description] - Parameter description.
 */
export const OpenApiParameter: {};
export type OpenApiRequestBody = {
    /**
     * - Request body content map keyed by MIME type.
     */
    content?: {
        [x: string]: {
            schema?: JsonSchemaObject;
        };
    };
};
/**
 * @typedef {Object} OpenApiRequestBody
 * @property {Object.<string, {schema?: JsonSchemaObject}>} [content] - Request body content map keyed by MIME type.
 */
export const OpenApiRequestBody: {};
export type OpenApiOperation = {
    /**
     * - Stable operation identifier used as the action/tool name.
     */
    operationId?: string;
    /**
     * - Short operation summary.
     */
    summary?: string;
    /**
     * - Operation description.
     */
    description?: string;
    /**
     * - Operation parameters.
     */
    parameters?: OpenApiParameter[];
    /**
     * - Operation request body schema.
     */
    requestBody?: OpenApiRequestBody;
};
/**
 * @typedef {Object} OpenApiOperation
 * @property {string} [operationId] - Stable operation identifier used as the action/tool name.
 * @property {string} [summary] - Short operation summary.
 * @property {string} [description] - Operation description.
 * @property {OpenApiParameter[]} [parameters] - Operation parameters.
 * @property {OpenApiRequestBody} [requestBody] - Operation request body schema.
 */
export const OpenApiOperation: {};
export type OpenApiSpec = {
    /**
     * - OpenAPI paths keyed by route, then method.
     */
    paths?: {
        [x: string]: {
            [x: string]: OpenApiOperation;
        };
    };
};
/**
 * @typedef {Object} OpenApiSpec
 * @property {Object.<string, Object.<string, OpenApiOperation>>} [paths] - OpenAPI paths keyed by route, then method.
 */
export const OpenApiSpec: {};
export type SmartActionToolFunction = {
    /**
     * - Function/tool name.
     */
    name: string;
    /**
     * - Function/tool description.
     */
    description?: string;
    /**
     * - JSON schema-like function parameters.
     */
    parameters?: JsonSchemaObject;
};
/**
 * @typedef {Object} SmartActionToolFunction
 * @property {string} name - Function/tool name.
 * @property {string} [description] - Function/tool description.
 * @property {JsonSchemaObject} [parameters] - JSON schema-like function parameters.
 */
export const SmartActionToolFunction: {};
export type SmartActionToolDefinition = {
    /**
     * - Tool type discriminator.
     */
    type: "function";
    /**
     * - Function metadata.
     */
    function: SmartActionToolFunction;
};
/**
 * @typedef {Object} SmartActionToolDefinition
 * @property {'function'} type - Tool type discriminator.
 * @property {SmartActionToolFunction} function - Function metadata.
 * @description Legacy provider-shaped tool definition.
 */
export const SmartActionToolDefinition: {};
export type SmartActionToolEffects = {
    /**
     * - Whether the tool only reads state.
     */
    read_only?: boolean;
    /**
     * - Whether the tool may destroy data.
     */
    destructive?: boolean;
    /**
     * - Whether repeated calls have the same effect.
     */
    idempotent?: boolean;
    /**
     * - Whether the tool may interact beyond the environment.
     */
    open_world?: boolean;
};
/**
 * @typedef {Object} SmartActionToolEffects
 * @property {boolean} [read_only] - Whether the tool only reads state.
 * @property {boolean} [destructive] - Whether the tool may destroy data.
 * @property {boolean} [idempotent] - Whether repeated calls have the same effect.
 * @property {boolean} [open_world] - Whether the tool may interact beyond the environment.
 */
export const SmartActionToolEffects: {};
export type SmartActionToolWhenContext = {
    /**
     * - Active Smart Environment.
     */
    env: import("./smart-environment.js").SmartEnv;
    /**
     * - Configured action key.
     */
    action_key: string;
    /**
     * - Final configured action entry.
     */
    action_entry: {
        [x: string]: unknown;
    };
};
/**
 * @typedef {Object} SmartActionToolWhenContext
 * @property {import('./smart-environment.js').SmartEnv} env - Active Smart Environment.
 * @property {string} action_key - Configured action key.
 * @property {Object.<string, unknown>} action_entry - Final configured action entry.
 */
export const SmartActionToolWhenContext: {};
export type SmartActionToolWhen = (context: SmartActionToolWhenContext) => boolean;
export function SmartActionToolWhen(): void;
export type SmartActionToolRequestProjectionContext = {
    /**
     * - Active Smart Environment.
     */
    env: import("./smart-environment.js").SmartEnv;
};
/**
 * @typedef {Object} SmartActionToolRequestProjectionContext
 * @property {import('./smart-environment.js').SmartEnv} env - Active Smart Environment.
 */
export const SmartActionToolRequestProjectionContext: {};
export type SmartActionToolProjectedRequest = {
    /**
     * - Exact natural action scope.
     */
    scope: object;
    /**
     * - Natural parameters passed to the action.
     */
    params: {
        [x: string]: unknown;
    };
};
/**
 * @typedef {Object} SmartActionToolProjectedRequest
 * @property {object} scope - Exact natural action scope.
 * @property {Object.<string, unknown>} params - Natural parameters passed to the action.
 */
export const SmartActionToolProjectedRequest: {};
export type SmartActionToolProjectRequest<TRequest extends unknown = {
    [x: string]: unknown;
}> = (request: TRequest, context: SmartActionToolRequestProjectionContext) => Promise<SmartActionToolProjectedRequest> | SmartActionToolProjectedRequest;
export function SmartActionToolProjectRequest(): void;
export type SmartActionToolProjectionContext<TRequest extends unknown = {
    [x: string]: unknown;
}> = {
    /**
     * - Active Smart Environment.
     */
    env: import("./smart-environment.js").SmartEnv;
    /**
     * - Resolved natural action scope.
     */
    scope: object;
    /**
     * - Validated public tool request.
     */
    request: TRequest;
    /**
     * - Validated natural action params.
     */
    params: {
        [x: string]: unknown;
    };
};
/**
 * @template {object} [TRequest=Object.<string, unknown>]
 * @typedef {Object} SmartActionToolProjectionContext
 * @property {import('./smart-environment.js').SmartEnv} env - Active Smart Environment.
 * @property {object} scope - Resolved natural action scope.
 * @property {TRequest} request - Validated public tool request.
 * @property {Object.<string, unknown>} params - Validated natural action params.
 */
export const SmartActionToolProjectionContext: {};
export type SmartActionToolProjectResult<TRequest extends unknown = {
    [x: string]: unknown;
}, TRawResult = unknown> = (raw_result: TRawResult, context: SmartActionToolProjectionContext<TRequest>) => Promise<unknown> | unknown;
export function SmartActionToolProjectResult(): void;
export type SmartActionCliDescriptor = {
    /**
     * - Optional CLI command override.
     */
    command?: string;
    /**
     * - Optional additional CLI commands.
     */
    aliases?: string[];
    /**
     * - Optional action-owned CLI examples.
     */
    examples?: string[];
};
/**
 * @typedef {Object} SmartActionCliDescriptor
 * @property {string} [command] - Optional CLI command override.
 * @property {string[]} [aliases] - Optional additional CLI commands.
 * @property {string[]} [examples] - Optional action-owned CLI examples.
 */
export const SmartActionCliDescriptor: {};
export type SmartActionToolDescriptor<TRequest extends unknown = {
    [x: string]: unknown;
}, TRawResult = unknown> = {
    /**
     * - Stable public tool name.
     */
    name: string;
    /**
     * - Model-facing guidance for selecting and correctly using this public tool.
     */
    description?: string;
    /**
     * - Optional capability predicate.
     */
    when?: SmartActionToolWhen;
    /**
     * - Optional CLI-specific command metadata.
     */
    cli?: SmartActionCliDescriptor;
    /**
     * - Optional public effect hints.
     */
    effects?: SmartActionToolEffects;
    /**
     * - Optional public-to-natural request projection.
     */
    project_request?: SmartActionToolProjectRequest<TRequest>;
    /**
     * - Optional public-request schema; valid only when project_request is present.
     */
    input_schema?: JsonSchemaObject;
    /**
     * - Optional natural-to-public result projection.
     */
    project_result?: SmartActionToolProjectResult<TRequest, TRawResult>;
    /**
     * - Optional projected-result schema; valid only when project_result is present.
     */
    output_schema?: JsonSchemaObject;
};
/**
 * @template {object} [TRequest=Object.<string, unknown>]
 * @template [TRawResult=unknown]
 * @typedef {Object} SmartActionToolDescriptor
 * @property {string} name - Stable public tool name.
 * @property {string} [description] - Model-facing guidance for selecting and correctly using this public tool.
 * @property {SmartActionToolWhen} [when] - Optional capability predicate.
 * @property {SmartActionCliDescriptor} [cli] - Optional CLI-specific command metadata.
 * @property {SmartActionToolEffects} [effects] - Optional public effect hints.
 * @property {SmartActionToolProjectRequest<TRequest>} [project_request] - Optional public-to-natural request projection.
 * @property {JsonSchemaObject} [input_schema] - Optional public-request schema; valid only when project_request is present.
 * @property {SmartActionToolProjectResult<TRequest, TRawResult>} [project_result] - Optional natural-to-public result projection.
 * @property {JsonSchemaObject} [output_schema] - Optional projected-result schema; valid only when project_result is present.
 */
export const SmartActionToolDescriptor: {};
export type SmartActionDescriptor = {
    /**
     * - Action key.
     */
    key: string;
    /**
     * - Human-readable action description.
     */
    description?: string;
    /**
     * - Instruction text used when presenting the action to a model.
     */
    instruction?: string;
    /**
     * - Input schema for natural action parameters.
     */
    input_schema: JsonSchemaObject;
    /**
     * - Optional direct action-result schema; null clears an inherited schema.
     */
    output_schema?: JsonSchemaObject | null;
    /**
     * - Action settings schema.
     */
    settings_config?: import("./smart-environment.js").SettingsConfig;
    /**
     * - MCP or provider-specific descriptor payload.
     */
    descriptor?: {
        [x: string]: unknown;
    } | null;
    /**
     * - Canonical or legacy tool definition.
     */
    tool?: SmartActionToolDescriptor | SmartActionToolDefinition | false | null;
};
/**
 * @typedef {Object} SmartActionDescriptor
 * @property {string} key - Action key.
 * @property {string} [description] - Human-readable action description.
 * @property {string} [instruction] - Instruction text used when presenting the action to a model.
 * @property {JsonSchemaObject} input_schema - Input schema for natural action parameters.
 * @property {JsonSchemaObject|null} [output_schema] - Optional direct action-result schema; null clears an inherited schema.
 * @property {import('./smart-environment.js').SettingsConfig} [settings_config] - Action settings schema.
 * @property {Object.<string, unknown>|null} [descriptor] - MCP or provider-specific descriptor payload.
 * @property {SmartActionToolDescriptor|SmartActionToolDefinition|false|null} [tool] - Canonical or legacy tool definition.
 */
export const SmartActionDescriptor: {};
export type SmartActionHandler = (params: {
    [x: string]: unknown;
}) => Promise<unknown> | unknown;
export function SmartActionHandler(): void;
export type SmartActionPreProcess = (params: {
    [x: string]: unknown;
}) => Promise<{
    [x: string]: unknown;
}> | {
    [x: string]: unknown;
};
export function SmartActionPreProcess(): void;
export type SmartActionPostProcess = (params: {
    [x: string]: unknown;
}, result: unknown) => Promise<unknown> | unknown;
export function SmartActionPostProcess(): void;
/**
 * Raw action exports, before the loader builds a configured action entry.
 * The optional default handler receives natural parameters from pre-processors.
 * Post-processors receive the parameters and result. A null output schema clears
 * an inherited schema. Tools may use a canonical or legacy definition, or be
 * disabled. Named exports can also provide action-specific metadata.
 */
export type SmartActionModule<TRequest extends unknown = {
    [x: string]: unknown;
}, TRawResult = unknown> = {
    default?: SmartActionHandler;
    description?: string;
    instruction?: string;
    input_schema?: JsonSchemaObject;
    output_schema?: JsonSchemaObject | null;
    settings_config?: import("./smart-environment.js").SettingsConfig;
    openapi?: OpenApiSpec;
    tool?: SmartActionToolDescriptor<TRequest, TRawResult> | SmartActionToolDefinition | false | null;
    pre_processes?: {
        [x: string]: SmartActionPreProcess;
    };
    post_processes?: {
        [x: string]: SmartActionPostProcess;
    };
    [export_name: string]: unknown;
};
/**
 * Raw action exports, before the loader builds a configured action entry.
 * The optional default handler receives natural parameters from pre-processors.
 * Post-processors receive the parameters and result. A null output schema clears
 * an inherited schema. Tools may use a canonical or legacy definition, or be
 * disabled. Named exports can also provide action-specific metadata.
 *
 * @template {object} [TRequest=Object.<string, unknown>]
 * @template [TRawResult=unknown]
 * @typedef {{
 *   default?: SmartActionHandler,
 *   description?: string,
 *   instruction?: string,
 *   input_schema?: JsonSchemaObject,
 *   output_schema?: JsonSchemaObject|null,
 *   settings_config?: import('./smart-environment.js').SettingsConfig,
 *   openapi?: OpenApiSpec,
 *   tool?: SmartActionToolDescriptor<TRequest, TRawResult>|SmartActionToolDefinition|false|null,
 *   pre_processes?: Object.<string, SmartActionPreProcess>,
 *   post_processes?: Object.<string, SmartActionPostProcess>,
 *   [export_name: string]: unknown
 * }} SmartActionModule
 */
export const SmartActionModule: {};
export type SmartActionData = {
    /**
     * - Stable action key.
     */
    key?: string;
    /**
     * - Adapter/source type used to load the action.
     */
    source_type?: "included" | "mjs" | "cjs" | "api" | string;
    /**
     * - Whether the action is enabled.
     */
    active?: boolean;
    /**
     * - Local module path for file-backed actions.
     */
    file_path?: string;
    /**
     * - Remote endpoint for API-backed actions.
     */
    api_url?: string;
};
/**
 * @typedef {Object} SmartActionData
 * @property {string} [key] - Stable action key.
 * @property {'included'|'mjs'|'cjs'|'api'|string} [source_type] - Adapter/source type used to load the action.
 * @property {boolean} [active] - Whether the action is enabled.
 * @property {string} [file_path] - Local module path for file-backed actions.
 * @property {string} [api_url] - Remote endpoint for API-backed actions.
 */
export const SmartActionData: {};
export type SmartActionAdapterMap = {
    /**
     * - Default action adapter class.
     */
    default?: import("./smart-environment.js").SmartEnvClass;
    /**
     * - Included-module action adapter class.
     */
    included?: import("./smart-environment.js").SmartEnvClass;
    /**
     * - ES module action adapter class.
     */
    mjs?: import("./smart-environment.js").SmartEnvClass;
    /**
     * - CommonJS action adapter class.
     */
    cjs?: import("./smart-environment.js").SmartEnvClass;
    /**
     * - API action adapter class.
     */
    api?: import("./smart-environment.js").SmartEnvClass;
};
/**
 * @typedef {Object} SmartActionAdapterMap
 * @property {import('./smart-environment.js').SmartEnvClass} [default] - Default action adapter class.
 * @property {import('./smart-environment.js').SmartEnvClass} [included] - Included-module action adapter class.
 * @property {import('./smart-environment.js').SmartEnvClass} [mjs] - ES module action adapter class.
 * @property {import('./smart-environment.js').SmartEnvClass} [cjs] - CommonJS action adapter class.
 * @property {import('./smart-environment.js').SmartEnvClass} [api] - API action adapter class.
 */
export const SmartActionAdapterMap: {};
export type SmartActionsOptions = {
    /**
     * - Mixed modules keyed by action. Resolve the tool's input and result types before invoking its projectors.
     */
    default_actions?: {
        [x: string]: SmartActionModule<never, never>;
    };
    /**
     * - Action adapter classes keyed by source type.
     */
    action_adapters?: SmartActionAdapterMap;
};
/**
 * @typedef {Object} SmartActionsOptions
 * @property {Object.<string, SmartActionModule<never, never>>} [default_actions] - Mixed modules keyed by action. Resolve the tool's input and result types before invoking its projectors.
 * @property {SmartActionAdapterMap} [action_adapters] - Action adapter classes keyed by source type.
 */
export const SmartActionsOptions: {};
