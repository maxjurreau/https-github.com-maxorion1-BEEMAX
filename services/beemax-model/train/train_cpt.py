"""Run continual causal pretraining with local weights and Parquet data."""
from beemax_train.common import finish, load, setup, training_options


def main():
    args, config, settings, training, validation = setup("cpt")
    from transformers import DataCollatorForSeq2Seq, Trainer, TrainingArguments

    options = training_options(settings, args.output)
    model, tokenizer = load(args, config, bf16=settings.get("bf16", False))
    max_tokens = config["context_tokens"]

    def encode(row):
        encoded = tokenizer(row["text"], add_special_tokens=False, return_attention_mask=False)["input_ids"]
        # Overlap one token so each token after the first has a loss target.
        encoded.append(tokenizer.eos_token_id)
        chunks = [encoded[i:i + max_tokens] for i in range(0, len(encoded), max_tokens - 1)]
        chunks = [part for part in chunks if len(part) > 1]
        return {"input_ids": chunks, "attention_mask": [[1] * len(part) for part in chunks], "labels": chunks}

    def prepare(data):
        def batch(rows):
            examples = [encode({"text": text}) for text in rows["text"]]
            return {key: [value for item in examples for value in item[key]]
                    for key in ("input_ids", "attention_mask", "labels")}
        mapped = data.map(batch, batched=True, remove_columns=data.column_names)
        if not len(mapped):
            raise ValueError("CPT split has no usable examples")
        return mapped

    trainer = Trainer(
        model=model, args=TrainingArguments(**options),
        train_dataset=prepare(training), eval_dataset=prepare(validation),
        processing_class=tokenizer,
        data_collator=DataCollatorForSeq2Seq(tokenizer, label_pad_token_id=-100),
    )
    trainer.train()
    finish("cpt", args, trainer, tokenizer)


if __name__ == "__main__":
    main()
