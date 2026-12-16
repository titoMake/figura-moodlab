/**
 * @moodlab/figura-format
 *
 * .bbmodel/figura-Format-Unterstuetzung:
 *  - parseBbmodel: rohes .bbmodel -> AnimationDocument + ModelStructure
 *    (Bones/Hierarchie, Face-UV, Texturen; Rohdaten bleiben erhalten)
 *  - serializeBbmodel: Dokument + Rohdaten -> gueltiges .bbmodel-JSON
 *    (Round-Trip: unberuehrte Felder bleiben strukturell identisch)
 *  - Bone-Mapping-Utility (namensbasiert + tolerant)
 *  - Export-Validierung mit maschinenlesbaren Fehlerdiagnosen
 */

export * from './types.js';
export { parseBbmodel, toClip, toKeyframe, toAnimator, BbmodelParseFailure, type ParsedBbmodel } from './parse.js';
export { serializeBbmodel, serializeBbmodelJson, type SerializeResult } from './serialize.js';
export {
  createBoneLookup,
  resolveBoneUuid,
  mapAnimatorsToBones,
  normalizeBoneName,
  levenshtein,
  type BoneLookup,
  type BoneResolution,
  type AnimatorBoneMapping,
} from './boneMap.js';
export {
  validateExport,
  formatIssues,
  boneMappingReport,
  type ValidationIssue,
  type ValidationResult,
  type ValidateExportOptions,
} from './validateExport.js';
