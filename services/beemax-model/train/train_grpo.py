"""Run offline GRPO: score estimates against approved historical outcomes."""
from beemax_data.rewards import outcome_reward
from beemax_train.common import finish, load, outcome_prompt, setup, training_options


def main():
    args, config, settings, training, _ = setup("grpo")
    from trl import GRPOConfig, GRPOTrainer

    if (settings.get("use_vllm") or settings.get("tools") or settings.get("log_completions")
            or settings.get("eval_strategy", "no") != "no"):
        raise ValueError("offline GRPO requires local generation without tools or completion logs")
    options = training_options(settings, args.output)
    model, tokenizer = load(args, config, bf16=settings.get("bf16", False))
    # Qwen and other decoder-only checkpoints here do not take segment IDs.
    tokenizer.model_input_names = [name for name in tokenizer.model_input_names if name != "token_type_ids"]
    context_budget = config["context_tokens"] - settings.get("max_completion_length", 256)
    requested_limit = settings.get("max_prompt_length", context_budget)
    if type(requested_limit) is not int or requested_limit < 1 or context_budget < 1:
        raise ValueError("invalid prompt or completion budget")
    limit = min(requested_limit, context_budget)
    options["max_prompt_length"] = limit

    def format_case(row):
        prompt = outcome_prompt(row)
        if len(tokenizer.apply_chat_template(prompt, tokenize=True, add_generation_prompt=True)) > limit:
            raise ValueError("outcome prompt exceeds the configured context")
        return {"prompt": prompt}

    trainer = GRPOTrainer(
        model=model, args=GRPOConfig(**options), train_dataset=training.map(format_case),
        processing_class=tokenizer, reward_funcs=outcome_reward,
    )
    trainer.train()
    finish("grpo", args, trainer, tokenizer)


if __name__ == "__main__":
    main()
