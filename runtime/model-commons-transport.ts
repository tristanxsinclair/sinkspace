import type {
  LocalModelTransport
} from './engineering-intelligence.js';

import {
  ModelCommons
} from './model-commons.js';

export class ModelCommonsTransport
  implements LocalModelTransport {

  readonly name =
    'lake-yange-model-commons';

    private readonly commons: ModelCommons;

  constructor(commons: ModelCommons) {
    this.commons = commons;
  }

  async inferStructured(
    input: {
      system: string;
      prompt: string;
      schema: unknown;
      max_output_tokens?: number;
    }
  ): Promise<unknown> {
    return this.commons
      .inferStructured({
        capability:
          'CODING',

        system:
          input.system,

        prompt:
          input.prompt,

        schema:
          input.schema,

        max_output_tokens:
          input.max_output_tokens ??
          1500,

        temperature:
          0.1
      });
  }
}
