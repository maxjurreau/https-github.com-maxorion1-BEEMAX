"""Train only on assistant targets in approved lineage-grounded examples."""
from functools import partial

from beemax_train.common import chat_template_options, encode_sft, finish, load, setup, training_options


def main():
    args, config, settings, training, validation = setup("sft")
    from transformers import DataCollatorForSeq2Seq
    from trl import SFTConfig, SFTTrainer

    mode = settings.pop("mode", "full")
    if mode not in {"full", "qlora"} or (mode == "qlora" and settings.get("fsdp")):
        raise ValueError("choose full or single-device QLoRA")
    options = training_options(settings, args.output)
    if {"dataset_kwargs", "max_length", "packing"}.intersection(options):
        raise ValueError("SFT preprocessing and context are controlled by the model configuration")
    model, tokenizer = load(args, config, qlora=mode == "qlora", bf16=settings.get("bf16", False))
    if mode == "qlora":
        from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
        model = get_peft_model(prepare_model_for_kbit_training(model),
                               LoraConfig(r=16, lora_alpha=32, target_modules="all-linear", task_type="CAUSAL_LM"))

    encode = partial(encode_sft, tokenizer=tokenizer, max_tokens=config["context_tokens"],
                     template_options=chat_template_options(config))
    trainer = SFTTrainer(
        model=model, args=SFTConfig(**options, max_length=config["context_tokens"],
                                    dataset_kwargs={"skip_prepare_dataset": True}),
        train_dataset=training.map(encode, remove_columns=training.column_names),
        eval_dataset=validation.map(encode, remove_columns=validation.column_names),
        processing_class=tokenizer,
        data_collator=DataCollatorForSeq2Seq(tokenizer, label_pad_token_id=-100),
    )
    trainer.train()
    finish("sft", args, trainer, tokenizer)


if __name__ == "__main__":
    main()
