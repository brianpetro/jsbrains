/**
 * Validates a tool call against its specification to ensure all parameters are correct.
 * This function checks if all provided keys in the tool call content match the expected types,
 * handles type coercion for numeric values, validates against enums, and ensures all required
 * parameters are present.
 *
 * @param {Object} tool - The tool object containing the function specification.
 * @param {Object} tool_call_content - The actual parameters passed to the tool function.
 * @returns {boolean} - Returns true if the tool call is valid.
 */
function is_valid_tool_call(tool, tool_call_content) {
  const props = tool.function.parameters.properties;
  if (typeof props !== 'undefined' && Object.keys(tool_call_content).length === 0){
    console.warn(`Invalid tool call: object is empty`);
    return false;
  }
  // check if all keys are in tool spec
  for (const [key, value] of Object.entries(tool_call_content)) {
    if (!props[key]){
      console.warn(`Invalid tool call: missing key ${key} in tool spec`, props);
      return false;
    }
    if (Array.isArray(value) && props[key].type === 'array') {
      // check if all items in the array are of the same type
      const itemType = typeof value[0];
      if (!value.every(item => typeof item === itemType)){
        console.warn(`Invalid tool call: array items are not of the same type`);
        return false;
      }
      // check if the array items are of the same type as the spec
      // if (props[key].items.type !== itemType) throw new Error(`Invalid tool call: array items are not of the same type as the spec`);
      if (props[key].items.type !== itemType){
        console.warn(`Invalid tool call: array items are not of the same type as the spec`);
        return false;
      }
    } else if (props[key].type !== typeof value) {
      if (props[key].type === 'number' && typeof value === 'string') {
        // check if value is a valid number
        if (isNaN(Number(value))) {
          console.warn(`Invalid tool call: value ${value} is not a valid number`);
          return false;
        }
        tool_call_content[key] = Number(value); // coerce to number (should mutate tool_call_content)
      // } else throw new Error(`Invalid tool call: value ${value} is not of type ${props[key].type}`);
      } else {
        console.warn(`Invalid tool call: value ${value} is not of type ${props[key].type}`);
        return false;
      }
    }
    // if (props[key].enum && !props[key].enum.includes(value)) throw new Error(`Invalid tool call: value ${value} is not in enum ${props[key].enum}`);
    if (props[key].enum && !props[key].enum.includes(tool_call_content[key])){
      console.warn(`Invalid tool call: value ${value} is not in enum ${props[key].enum}`);
      return false;
    }
  }
  // check if all required keys are present
  for (const key of tool.function.parameters.required ?? []) {
    // if (!tool_call_content[key]) throw new Error(`Invalid tool call: missing required key ${key}`);
    if (typeof tool_call_content[key] === 'undefined') {
      console.warn(`Invalid tool call: missing required key ${key}`);
      return false;
    }
    if (tool_call_content[key] === '') {
      console.warn(`Empty value for required key ${key}`);
      return false;
    }
  }
  return true;
}
export { is_valid_tool_call };
