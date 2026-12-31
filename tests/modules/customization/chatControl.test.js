import crypto from "node:crypto";
import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const transactionMode = vi.hoisted(() => ({ supported: true }));
vi.mock("../../../src/config/database.js", async (importOriginal) => ({
  ...(await importOriginal()),
  supportsTransactions: async () => transactionMode.supported,
}));

import { app } from "../../../src/app.js";
import { resetAllRateLimits } from "../../../src/middleware/rateLimiters.js";
import {
  CustomRequest,
  CustomRequestAction,
  CustomRequestStatus,
  CustomRequestType,
} from "../../../src/modules/customization/customRequest.model.js";
import { CustomRequestQuote, CustomQuoteStatus } from "../../../src/modules/customization/customRequestQuote.model.js";
import {
  CustomOrder,
  CustomCompletionStatus,
  CustomFulfillmentStatus,
  CustomOrderPaymentPlan,
  CustomOrderPaymentStatus,
  CustomProductionStatus,
} from "../../../src/modules/customization/customOrder.model.js";
import { promoteToAdmin, registerUser } from "../../helpers/auth.js";
import { useTestDatabase } from "../../helpers/database.js";

useTestDatabase();
afterEach(() => {
  transactionMode.supported = true;
  resetAllRateLimits();
});

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const idemKey = (suffix) => `chat-ctrl-${suffix}-${"Ab3_".repeat(12)}`;

async function seedCustomRequest(ownerId, status = CustomRequestStatus.SUBMITTED) {
  const hash = crypto.createHash("sha256").update("policy").digest("hex");
  const requestNumber = `CUS-${Math.floor(10000 + Math.random() * 89999)}`;
  return CustomRequest.create({
    requestNumber,
    owner: ownerId,
    type: CustomRequestType.OWN_DESIGN,
    category: {
      id: new mongoose.Types.ObjectId(),
      name: "Langa Blouse",
      slug: "langa-blouse",
      revision: 0,
    },
    configuration: {
      existingProductEnabled: true,
      ownDesignEnabled: true,
      optionGroups: [],
      ageGroups: [],
      sizes: [],
      measurementFields: [],
      referenceImageLimit: 4,
    },
    policy: {
      key: "CUSTOMIZATION_POLICY",
      revision: 1,
      hash,
    },
    requirements: {
      description: "Silk festive langa blouse set",
      selectedOptions: [],
    },
    sizing: {
      measurements: [],
    },
    references: [],
    status,
    history: [
      {
        action: CustomRequestAction.SUBMIT,
        status,
        at: new Date(),
        actor: ownerId,
        requestId: "seed-1",
        version: 0,
      },
    ],
    creationIdempotencyKeyHash: crypto
      .createHash("sha256")
      .update(requestNumber)
      .digest("hex"),
    creationFingerprint: hash,
  });
}

describe("customization chat close/reopen control", () => {
  it("allows admin to close chat anytime (including after delivery), blocks customer messages while closed, preserves internal notes, and supports reopening", async () => {
    const customer = await registerUser(app);
    const admin = await registerUser(app);
    await promoteToAdmin(admin.registration.email);
    const adminAuth = await request(app)
      .post("/api/auth/admin/login")
      .send({
        email: admin.registration.email,
        password: admin.registration.password,
      });
    expect(adminAuth.status).toBe(200);
    const adminToken = adminAuth.body.data.accessToken;

    const customReq = await seedCustomRequest(
      customer.user.id,
      CustomRequestStatus.DELIVERED,
    );
    const number = customReq.requestNumber;

    // 1. Customer can send a message while chat is open
    const firstMsg = await request(app)
      .post(`/api/custom-requests/${number}/messages`)
      .set(bearer(customer.accessToken))
      .set("Idempotency-Key", idemKey("c1"))
      .send({ message: "Received the parcel, looks lovely!" });
    expect(firstMsg.status).toBe(201);

    // 2. Admin closes chat after delivery (version bumped to 1 by firstMsg)
    const closeRes = await request(app)
      .post(`/api/admin/customization/requests/${number}/actions`)
      .set(bearer(adminToken))
      .send({
        action: CustomRequestAction.CLOSE_CHAT,
        expectedVersion: 1,
      });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.chatClosed).toBe(true);
    expect(closeRes.body.data.status).toBe(CustomRequestStatus.DELIVERED);

    // 3. Customer reply is blocked when chatClosed is true
    const blockedCustomerMsg = await request(app)
      .post(`/api/custom-requests/${number}/messages`)
      .set(bearer(customer.accessToken))
      .set("Idempotency-Key", idemKey("c2"))
      .send({ message: "One more message after close" });
    expect(blockedCustomerMsg.status).toBe(422);

    // 4. Admin public reply also requires reopening first, while internal notes stay allowed
    const blockedAdminReply = await request(app)
      .post(`/api/admin/customization/requests/${number}/replies`)
      .set(bearer(adminToken))
      .set("Idempotency-Key", idemKey("a1"))
      .send({ message: "Replying publicly while closed" });
    expect(blockedAdminReply.status).toBe(422);

    const internalNote = await request(app)
      .post(`/api/admin/customization/requests/${number}/notes`)
      .set(bearer(adminToken))
      .set("Idempotency-Key", idemKey("n1"))
      .send({ message: "Delivery confirmed by courier." });
    expect(internalNote.status).toBe(201);

    // 5. Admin reopens chat (version is 3 after close + internal note)
    const reopenRes = await request(app)
      .post(`/api/admin/customization/requests/${number}/actions`)
      .set(bearer(adminToken))
      .send({
        action: CustomRequestAction.REOPEN_CHAT,
        expectedVersion: 3,
      });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.chatClosed).toBe(false);

    // 6. Customer can message again once reopened
    const resumedMsg = await request(app)
      .post(`/api/custom-requests/${number}/messages`)
      .set(bearer(customer.accessToken))
      .set("Idempotency-Key", idemKey("c3"))
      .send({ message: "Thanks for reopening!" });
    expect(resumedMsg.status).toBe(201);
  });

  it("supports customer request cancellation before acceptance, unpaid order cancellation, and auto-closing chat on order completion", async () => {
    const customer = await registerUser(app);
    const admin = await registerUser(app);
    await promoteToAdmin(admin.registration.email);
    const adminAuth = await request(app)
      .post("/api/auth/admin/login")
      .send({
        email: admin.registration.email,
        password: admin.registration.password,
      });
    const adminToken = adminAuth.body.data.accessToken;

    // A. Customer cancels pre-payment QUOTE_SENT request -> closes chat and supersedes quote
    const reqToCancel = await seedCustomRequest(
      customer.user.id,
      CustomRequestStatus.QUOTE_SENT,
    );
    const quote = await CustomRequestQuote.create({
      request: reqToCancel._id,
      requestNumber: reqToCancel.requestNumber,
      revision: 1,
      status: CustomQuoteStatus.SENT,
      charges: {
        basePaise: 100000,
        customizationPaise: 0,
        materialPaise: 0,
        otherPaise: 0,
        shippingPaise: 0,
        discountPaise: 0,
        finalPaise: 100000,
      },
      currency: "INR",
      expiryDays: 7,
      sentAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000),
      policy: {
        key: "CUSTOMIZATION_POLICY",
        revision: 1,
        hash: reqToCancel.policy.hash,
      },
      preparedBy: new mongoose.Types.ObjectId(),
    });
    const cancelReqRes = await request(app)
      .post(`/api/custom-requests/${reqToCancel.requestNumber}/cancel`)
      .set(bearer(customer.accessToken))
      .send({ expectedVersion: 0 });
    expect(cancelReqRes.status).toBe(200);
    expect(cancelReqRes.body.data.status).toBe(CustomRequestStatus.CANCELLED);
    expect(cancelReqRes.body.data.chatClosed).toBe(true);
    const updatedQuote = await CustomRequestQuote.findById(quote._id).lean();
    expect(updatedQuote.status).toBe(CustomQuoteStatus.SUPERSEDED);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 86400000);
    const acceptedQuotePayload = (hash) => ({
      quoteId: quote._id,
      revision: 1,
      charges: {
        basePaise: 100000,
        customizationPaise: 0,
        materialPaise: 0,
        otherPaise: 0,
        shippingPaise: 0,
        discountPaise: 0,
        finalPaise: 100000,
      },
      finalPaise: 100000,
      currency: "INR",
      expiryDays: 7,
      sentAt: now,
      expiresAt,
      policy: {
        key: "CUSTOMIZATION_POLICY",
        revision: 1,
        hash,
        publishedAt: now,
        snapshot: {
          title: "Policy",
          sections: [
            {
              heading: "Terms",
              paragraphs: ["Custom pieces are stitched to order."],
              bullets: [],
            },
          ],
        },
      },
      policyRevision: 1,
      policyHash: hash,
    });

    // B. Customer cancels unpaid PREPAID_PENDING custom order -> updates both order & request
    const reqWithOrder = await seedCustomRequest(
      customer.user.id,
      CustomRequestStatus.PAYMENT_PENDING,
    );
    const unpaidOrderNumber = `${reqWithOrder.requestNumber}-ORDER`;
    await CustomOrder.create({
      orderNumber: unpaidOrderNumber,
      request: reqWithOrder._id,
      requestNumber: reqWithOrder.requestNumber,
      owner: customer.user.id,
      quote: acceptedQuotePayload(reqWithOrder.policy.hash),
      shippingAddress: {
        recipientName: "Ananya Rao",
        phone: "9876543210",
        email: "ananya@example.com",
        addressLine1: "12 MG Road",
        city: "Bengaluru",
        district: "Bengaluru Urban",
        state: "Karnataka",
        pincode: "560001",
      },
      paymentMethod: "PREPAID",
      paymentPlan: CustomOrderPaymentPlan.FULL,
      advancePaise: 100000,
      balancePaise: 0,
      paidPaise: 0,
      paymentStatus: CustomOrderPaymentStatus.PREPAID_PENDING,
      productionStatus: CustomProductionStatus.NOT_STARTED,
      fulfillmentStatus: CustomFulfillmentStatus.UNFULFILLED,
      completionStatus: CustomCompletionStatus.OPEN,
      acceptanceIdempotencyKeyHash: crypto
        .createHash("sha256")
        .update(unpaidOrderNumber)
        .digest("hex"),
      acceptanceFingerprint: reqWithOrder.policy.hash,
      history: [],
    });
    const cancelOrderRes = await request(app)
      .post(`/api/custom-orders/${unpaidOrderNumber}/cancel`)
      .set(bearer(customer.accessToken))
      .send({ expectedVersion: 0 });
    expect(cancelOrderRes.status).toBe(200);
    expect(cancelOrderRes.body.data.completionStatus).toBe(
      CustomCompletionStatus.CANCELLED,
    );
    const linkedAfterCancel = await CustomRequest.findById(reqWithOrder._id).lean();
    expect(linkedAfterCancel.status).toBe(CustomRequestStatus.CANCELLED);
    expect(linkedAfterCancel.chatClosed).toBe(true);

    // C. Admin completing a delivered custom order automatically closes chat on linked request
    const deliveredReq = await seedCustomRequest(
      customer.user.id,
      CustomRequestStatus.DELIVERED,
    );
    const deliveredOrderNum = `${deliveredReq.requestNumber}-ORDER`;
    await CustomOrder.create({
      orderNumber: deliveredOrderNum,
      request: deliveredReq._id,
      requestNumber: deliveredReq.requestNumber,
      owner: customer.user.id,
      quote: acceptedQuotePayload(deliveredReq.policy.hash),
      shippingAddress: {
        recipientName: "Ananya Rao",
        phone: "9876543210",
        email: "ananya@example.com",
        addressLine1: "12 MG Road",
        city: "Bengaluru",
        district: "Bengaluru Urban",
        state: "Karnataka",
        pincode: "560001",
      },
      paymentMethod: "PREPAID",
      paymentPlan: CustomOrderPaymentPlan.FULL,
      advancePaise: 100000,
      balancePaise: 0,
      paidPaise: 100000,
      paymentStatus: CustomOrderPaymentStatus.PREPAID_CONFIRMED,
      productionStatus: CustomProductionStatus.READY_TO_SHIP,
      fulfillmentStatus: CustomFulfillmentStatus.DELIVERED,
      completionStatus: CustomCompletionStatus.OPEN,
      acceptanceIdempotencyKeyHash: crypto
        .createHash("sha256")
        .update(deliveredOrderNum)
        .digest("hex"),
      acceptanceFingerprint: deliveredReq.policy.hash,
      history: [],
    });
    const completeRes = await request(app)
      .post(`/api/admin/customization/orders/${deliveredOrderNum}/fulfillment`)
      .set(bearer(adminToken))
      .send({ action: CustomRequestAction.COMPLETE, expectedVersion: 0 });
    expect(completeRes.status).toBe(200);
    const completedReq = await CustomRequest.findById(deliveredReq._id).lean();
    expect(completedReq.status).toBe(CustomRequestStatus.COMPLETED);
    expect(completedReq.chatClosed).toBe(true);
  });
});
