import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { AstNode } from "langium";

import { parameterOf } from "#/read-song/automation.ts";
import { problemAt } from "#/read-song/problem.ts";
import type { From, Problem } from "#/read-song/problem.ts";
import { controlNameOf } from "#/read-song/read-bars/index.ts";
import {
  isArticulation,
  isAttribute,
  isAutomation,
  isControlLine,
  isFn,
  isGroove,
  isIf,
  isKitVoice,
  isLet,
  isMaster,
  isParam,
  isPlayParam,
  isPluginArgument,
  isPluginParam,
  isSounding,
  isWith,
} from "#generated/langium/ast.ts";
import type { Attribute } from "#generated/langium/ast.ts";

/** @hime5 fumx.repeats.claim */
interface Claim {
  readonly holder: AstNode;
  readonly key: string;
  readonly property: string;
  readonly message: string;
}

/** @hime5 fumx.repeats.claimant */
type Claimant = From<AstNode, Option.Option<Claim>>;

const branchOf: From<AstNode, string> = (node) => {
  if (isIf(node.$container)) {
    return node.$containerProperty ?? "";
  }
  return "";
};

const named: From<
  Readonly<{ node: AstNode; name: string; kind: string }>,
  Option.Option<Claim>
> = ({ node, name, kind }) =>
  pipe(
    Option.fromNullishOr(node.$container),
    Option.map((holder) => ({
      holder,
      key: `${kind}:${branchOf(node)}:${name}`,
      property: "name",
      message: `${name} という名前はすでに使われています`,
    })),
  );

const nameClaim: Claimant = (node) => {
  if (isFn(node)) {
    return named({ node, name: node.name, kind: "fn" });
  }
  if (isLet(node) || isParam(node)) {
    return named({ node, name: node.name, kind: "value" });
  }
  if (isKitVoice(node) || isPluginParam(node)) {
    return named({ node, name: node.name, kind: node.$type });
  }
  return Option.none();
};

const lineClaim: Claimant = (node) => {
  if (isControlLine(node)) {
    const name = controlNameOf(node);
    return Option.some({
      holder: node.$container,
      key: name,
      property: "control",
      message: `${name} の行は 1 小節に 1 つだけ書きます`,
    });
  }
  if (isAutomation(node)) {
    const name = `${node.target.$refText}.${parameterOf(node)}`;
    return Option.some({
      holder: node.$container,
      key: name,
      property: "parameter",
      message: `${name} の automate は 1 小節に 1 つだけ書きます`,
    });
  }
  return Option.none();
};

const singleClaim: Claimant = (node) => {
  if (isGroove(node) || isMaster(node)) {
    const word = { Groove: "groove", Master: "master" }[node.$type];
    return Option.some({
      holder: node.$container,
      key: node.$type,
      property: "$type",
      message: `${word} は 1 曲に 1 つだけ書きます`,
    });
  }
  if (isPluginArgument(node) && isWith(node.$container)) {
    return named({ node, name: node.name, kind: node.$type });
  }
  return Option.none();
};

const attributeMessageOf: From<Attribute, string> = (attribute) => {
  if (isArticulation(attribute)) {
    return "staccato、legato、accent は 1 つの音にどれか 1 つだけ書きます";
  }
  return "同じ指定は 1 つの音に 1 つだけ書きます";
};

const attributeClaim: Claimant = (node) => {
  if (!isAttribute(node) || !isSounding(node.$container) || isPlayParam(node) || isWith(node)) {
    return Option.none();
  }
  return Option.some({
    holder: node.$container,
    key: node.$type,
    property: "$type",
    message: attributeMessageOf(node),
  });
};

/** @hime5 fumx.repeats.claimants-by-node-type */
const CLAIMANTS: Readonly<Record<string, Claimant>> = {
  Automation: lineClaim,
  ControlLine: lineClaim,
  Fn: nameClaim,
  Groove: singleClaim,
  KitVoice: nameClaim,
  Let: nameClaim,
  Master: singleClaim,
  Param: nameClaim,
  PluginArgument: singleClaim,
  PluginParam: nameClaim,
};

const claimOf: Claimant = (node) => {
  const claimant = Option.getOrElse(Rec.get(CLAIMANTS, node.$type), () => attributeClaim);
  return claimant(node);
};

export const repeatProblemsOf: From<readonly AstNode[], readonly Problem[]> = (nodes) => {
  const taken = new Map<AstNode, Set<string>>();
  return pipe(
    nodes,
    Arr.flatMap((node) =>
      pipe(
        claimOf(node),
        Option.filter(({ holder, key }) => {
          const keys = taken.getOrInsertComputed(holder, () => new Set());
          const isTaken = keys.has(key);
          keys.add(key);
          return isTaken;
        }),
        Option.map(({ property, message }) => problemAt(node)(property)(message)),
        Option.toArray,
      ),
    ),
  );
};
