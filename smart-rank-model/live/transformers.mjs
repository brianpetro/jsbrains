import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartRankModel } from '../smart_rank_model.js';
import { SmartRankTransformersAdapter } from '../adapters/transformers.js';

const query = "Organic skincare products for sensitive skin";
const documents = [
    "Eco-friendly kitchenware for modern homes",
    "Biodegradable cleaning supplies for eco-conscious consumers",
    "Organic cotton baby clothes for sensitive skin",
    "Natural organic skincare range for sensitive skin",
    "Tech gadgets for smart homes: 2024 edition",
    "Sustainable gardening tools and compost solutions",
    "Sensitive skin-friendly facial cleansers and toners",
    "Organic food wraps and storage solutions",
    "All-natural pet food for dogs with allergies",
    "Yoga mats made from recycled materials",
];
const expected_top = "Natural organic skincare range for sensitive skin";
const query2 = "What is the capital of the United States?";
const docs2 = [
  "Carson City is the capital city of the American state of Nevada.",
  "The Commonwealth of the Northern Mariana Islands is a group of islands in the Pacific Ocean. Its capital is Saipan.",
  "Washington, D.C. (also known as simply Washington or D.C., and officially as the District of Columbia) is the capital of the United States. It is a federal district.",
  "Capital punishment (the death penalty) has existed in the United States since before the United States was a country. As of 2017, capital punishment is legal in 30 of the 50 states."
];
const expected_top2 = "Washington, D.C. (also known as simply Washington or D.C., and officially as the District of Columbia) is the capital of the United States. It is a federal district.";

async function test_model(model_key, opts = {}) {
  const model = new SmartRankModel({
    adapters: { transformers: SmartRankTransformersAdapter },
    settings: { adapter: 'transformers', model_key, ...opts },
  });
  await model.adapter.load();

  // Test skincare ranking
  const response = await model.rank(query, documents, { return_documents: true, top_k: 10 });
  // console.log({response});
  assert.equal(documents[response[0].index], expected_top, 'The top document should correctly identify the most relevant skincare document');
  
  // Test capital city ranking
  const response2 = await model.rank(query2, docs2, { return_documents: true, top_k: 10 });
  // console.log({response2});
  assert.equal(docs2[response2[0].index], expected_top2, 'The top document should correctly identify Washington, D.C. as the capital');
}

// Test cases for different models
const test_cases = [
  {
    name: 'jina-reranker-v1-tiny-en',
    model_key: 'jinaai/jina-reranker-v1-tiny-en'
  },
  {
    name: 'jina-reranker-v1-turbo-en',
    model_key: 'jinaai/jina-reranker-v1-turbo-en'
  },
  {
    name: 'mxbai-rerank-xsmall-v1',
    model_key: 'mixedbread-ai/mxbai-rerank-xsmall-v1'
  },
  {
    name: 'bge-reranker-base',
    model_key: 'Xenova/bge-reranker-base',
    opts: { quantized: true }
  }
];

// Generate test cases dynamically
for (const test_case of test_cases) {
  test(`${test_case.name} rank function returns expected results`, { timeout: 30000 }, async () => {
    await test_model(test_case.model_key, test_case.opts || {});
  });
}
