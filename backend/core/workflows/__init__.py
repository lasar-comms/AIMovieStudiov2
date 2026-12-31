"""ComfyUI workflow templates and the instruction text they send to a model."""

import json
import re


class WorkflowTextError(ValueError):
    """The text a workflow sends to its model cannot be established before dispatch."""


# Nodes that hand text to a model, with the inputs that carry it.
_ENCODERS = {
    "CLIPTextEncode": ("text",),
    "CLIPTextEncodePositive": ("text",),
    "CLIPTextEncodeNegative": ("text",),
    "T5TextEncode": ("text",),
    "T5TextEncodeNegative": ("text",),
    "TextEncodeQwenImageEdit": ("prompt",),
    "TextEncodeQwenImageEditPlus": ("prompt",),
    "Krea2ImageNode": ("prompt",),
    "MiniMaxH3ImageToVideo": ("prompt",),
    "MiniMaxH3ReferenceToVideo": ("prompt",),
}
# Nodes that only hold text for another node.
_TEXT_SOURCES = {"PrimitiveString", "PrimitiveStringMultiline"}
# Input names that carry instructions on nodes this module does not know.
_TEXT_INPUT = re.compile(r"(?:^|_)(?:text|prompt|caption|string)(?:_[a-z])?$|^(?:clip_l|clip_g|t5xxl)$")
_NEGATIVE = re.compile(r"NEGATIVE_PROMPT_PLACEHOLDER|\{negative_prompt\}|__NEGATIVE__")
_POSITIVE = re.compile(r"(?<!NEGATIVE_)PROMPT_PLACEHOLDER|\{prompt\}|__PROMPT__")


def _is_link(value) -> bool:
    return isinstance(value, list) and len(value) == 2 and isinstance(value[0], str)


def _switch_branch(workflow: dict, node: dict) -> str | None:
    """Name the input a switch passes on, or None when the graph does not settle it."""
    value = node.get("inputs", {}).get("switch")
    if _is_link(value):
        source = workflow.get(value[0], {})
        value = source.get("inputs", {}).get("value") if source.get("class_type") == "PrimitiveBoolean" else None
    return {True: "on_true", False: "on_false"}.get(value) if isinstance(value, bool) else None


def _text_source(workflow: dict, link: list) -> tuple[str, dict]:
    """Follow a text link through settled switches to the node that provides the text."""
    seen = set()
    while _is_link(link) and link[0] not in seen:
        seen.add(link[0])
        node = workflow.get(link[0], {})
        branch = _switch_branch(workflow, node) if node.get("class_type") == "ComfySwitchNode" else None
        if branch is None:
            return link[0], node
        link = node["inputs"].get(branch)
    return "", {}


def _active_nodes(workflow: dict) -> list[str]:
    """Nodes ComfyUI can run: everything upstream of a node that nothing else consumes."""
    links, consumed = {}, set()
    for node_id, node in workflow.items():
        if not isinstance(node, dict):
            continue
        sources = {name: value[0] for name, value in node.get("inputs", {}).items() if _is_link(value)}
        consumed.update(sources.values())
        if node.get("class_type") == "ComfySwitchNode":
            branch = _switch_branch(workflow, node)
            if branch:  # ComfyUI does not run the branch that is switched off.
                sources = {name: source for name, source in sources.items() if name in ("switch", branch)}
        links[node_id] = list(sources.values())
    pending = [node_id for node_id in links if node_id not in consumed]
    active = []
    while pending:
        node_id = pending.pop()
        if node_id in links and node_id not in active:
            active.append(node_id)
            pending.extend(links[node_id])
    return active


def instruction_texts(workflow: dict) -> dict[str, str]:
    """Return every text the workflow sends to its model, keyed by "node.input"."""
    texts = {}
    for node_id in _active_nodes(workflow):
        node = workflow[node_id]
        class_type, inputs = node.get("class_type", ""), node.get("inputs", {})
        if class_type in _TEXT_SOURCES:
            continue
        known = _ENCODERS.get(class_type)
        for name, value in inputs.items():
            if known is not None and name not in known:
                continue
            if known is None and not _TEXT_INPUT.search(name):
                continue
            if _is_link(value):
                source_id, source = _text_source(workflow, value)
                if known is None or source.get("class_type") not in _TEXT_SOURCES:
                    raise WorkflowTextError(f"Workflow node {node_id} receives text that cannot be verified.")
                for source_name in ("value", "string"):
                    text = source.get("inputs", {}).get(source_name)
                    if isinstance(text, str):
                        texts[f"{source_id}.{source_name}"] = text
                    elif text is not None:
                        raise WorkflowTextError(f"Workflow node {source_id} receives text that cannot be verified.")
            elif isinstance(value, str) and value.strip():
                if known is None:
                    raise WorkflowTextError(f"Workflow node {node_id} adds text that cannot be verified.")
                texts[f"{node_id}.{name}"] = value
    return texts


def read_instructions(
    workflow: dict, prompt: str, negative_prompt: str | None
) -> tuple[str, str | None, dict[str, str]]:
    """Resolve the positive, negative and fixed text of a workflow template.

    Wording a template puts around its placeholder becomes part of the returned prompt.
    """
    positive, negative, fixed = set(), set(), {}
    for slot, text in instruction_texts(workflow).items():
        if _NEGATIVE.search(text) and _POSITIVE.search(text):
            raise WorkflowTextError("The workflow mixes shot and negative instructions in one text.")
        if _NEGATIVE.search(text):
            negative.add(_NEGATIVE.sub(lambda _: negative_prompt or "", text))
        elif _POSITIVE.search(text):
            positive.add(_POSITIVE.sub(lambda _: prompt, text))
        else:
            fixed[slot] = text
    if not positive:
        raise WorkflowTextError("The workflow has no place for the shot instructions.")
    if len(positive) > 1 or len(negative) > 1:
        raise WorkflowTextError("The workflow words the same instructions in different ways.")
    return positive.pop(), (negative.pop() if negative else "") or None, fixed


def write_instructions(
    workflow: dict, prompt: str, negative_prompt: str | None, fixed_text: dict[str, str]
) -> dict[str, str]:
    """Return the prepared text for every slot of a workflow template, keyed by "node.input"."""
    values = {}
    has_negative = False
    for slot, text in instruction_texts(workflow).items():
        if _NEGATIVE.search(text):
            values[slot] = negative_prompt or ""
            has_negative = True
        elif _POSITIVE.search(text):
            values[slot] = prompt
        elif slot in fixed_text:
            values[slot] = fixed_text[slot]
        else:
            raise WorkflowTextError("The workflow contains wording that was not prepared.")
    if prompt not in values.values():
        raise WorkflowTextError("The workflow has no place for the shot instructions.")
    if negative_prompt and not has_negative:
        raise WorkflowTextError("The workflow has no place for the negative instructions.")
    if fixed_text.keys() - values.keys():
        raise WorkflowTextError("The prepared wording does not belong to this workflow.")
    return values


def set_instructions(workflow: dict, values: dict[str, str]) -> None:
    """Write prepared text into a workflow graph that is ready to submit."""
    for slot, text in values.items():
        node_id, name = slot.rsplit(".", 1)
        workflow[node_id]["inputs"][name] = text
    # An empty negative slot carries no instructions, so it does not appear in the graph's texts.
    if instruction_texts(workflow) != {slot: text for slot, text in values.items() if text.strip()}:
        raise WorkflowTextError("The workflow would change the prepared instructions.")


def snapshot(workflow: dict) -> str:
    """Freeze a workflow so that later edits to the template cannot reach admitted work."""
    return json.dumps(workflow, ensure_ascii=False)
