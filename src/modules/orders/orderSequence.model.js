import { createSchema, registerModel } from "../../utils/schema.js";

export const ORDER_SEQUENCE_KEY = "ORDER";

const schema = createSchema(
  {
    key: {
      type: String,
      required: true,
      enum: [ORDER_SEQUENCE_KEY],
      unique: true,
      immutable: true,
    },
    value: { type: Number, required: true, min: 10000, validate: Number.isInteger },
  },
  { collection: "orderSequences" },
);

export const OrderSequence = registerModel("OrderSequence", schema);
