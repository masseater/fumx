import { DefaultDocumentValidator } from "langium";
import type { ValidateSingleNodeOptions } from "langium";

export class SongValidator extends DefaultDocumentValidator {
  private readonly songOnly = { validateNode: true, validateChildren: false };

  protected override validateSingleNodeOptions(): ValidateSingleNodeOptions {
    return this.songOnly;
  }
}
