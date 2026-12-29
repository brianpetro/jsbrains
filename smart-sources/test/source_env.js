import { source_markdown_get_embed_input } from '../actions/get_embed_input/markdown.js';
import { parse_blocks } from 'smart-blocks/content_parsers/parse_blocks.js';
import { SmartEnv } from 'smart-environment/smart_env.js';
import { SmartFs } from 'smart-file-system/smart_fs.js';
import { NodeFsSmartFsAdapter } from 'smart-file-system/adapters/node_fs.js';
import { SmartSources } from 'smart-sources/smart_sources.js';
import { SmartSource } from 'smart-sources/smart_source.js';
import { SmartBlocks } from 'smart-blocks/smart_blocks.js';
import { SmartBlock } from 'smart-blocks/smart_block.js';
import { MarkdownSourceContentAdapter } from 'smart-sources/adapters/markdown_source.js';
import { MarkdownBlockContentAdapter } from 'smart-blocks/adapters/markdown_block.js';
import ajson_data_adapter from 'smart-sources/adapters/data/ajson_multi_file.js';

export async function create_source_env(env_path, { prevent_import_on_load = false } = {}) {
  const env = await SmartEnv.create({}, {
    env_path,
    modules: {
      smart_fs: { class: SmartFs, adapter: NodeFsSmartFsAdapter },
    },

    actions: { source_markdown_get_embed_input: { action: source_markdown_get_embed_input } },
    collections: {
      smart_sources: {
        class: SmartSources,
        item_type: SmartSource,
        process_embed_queue: false,
        prevent_import_on_load,
        content_parsers: [parse_blocks],
        data_adapter: ajson_data_adapter,
        source_adapters: {
          default: MarkdownSourceContentAdapter,
          md: MarkdownSourceContentAdapter,
        }
      },
      smart_blocks: {
        class: SmartBlocks,
        item_type: SmartBlock,
        data_adapter: ajson_data_adapter,
        block_adapters: {
          md: MarkdownBlockContentAdapter,
          default: MarkdownBlockContentAdapter,
        }
      },
    },
    default_settings: {
      smart_sources: {
        data_dir: 'multi'
      }
    }
  });

  env.embedding_models = {};
  await env.load();
  return env;
}
