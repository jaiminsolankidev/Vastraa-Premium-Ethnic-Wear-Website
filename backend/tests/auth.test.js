const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const User = require("../src/models/User");

describe("Module 1: Authentication & Authorization API", () => {
  test("POST /api/auth/register creates customer, hashes password, and prevents role escalation", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Meera Nair",
      email: "meera@vastraatest.in",
      password: "Password123",
      phone: "+91 98765 43210",
      role: "admin" // Should be ignored server-side
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe("meera@vastraatest.in");
    expect(res.body.user.role).toBe("customer");
    expect(res.body.user.password).toBeUndefined();

    const dbUser = await User.findOne({ email: "meera@vastraatest.in" }).select("+password");
    expect(dbUser.password).not.toBe("Password123");
  });

  test("POST /api/auth/register rejects duplicate email with 409", async () => {
    await User.create({
      name: "Existing Patron",
      email: "dup@vastraatest.in",
      password: "Password123"
    });

    const res = await request(app).post("/api/auth/register").send({
      name: "Duplicate",
      email: "dup@vastraatest.in",
      password: "Password123"
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test("POST /api/auth/login rejects invalid credentials with 401 and succeeds with valid password", async () => {
    await User.create({
      name: "Ananya",
      email: "ananya@vastraatest.in",
      password: "Password123"
    });

    const badRes = await request(app).post("/api/auth/login").send({
      email: "ananya@vastraatest.in",
      password: "WrongPassword"
    });
    expect(badRes.status).toBe(401);

    const goodRes = await request(app).post("/api/auth/login").send({
      email: "ananya@vastraatest.in",
      password: "Password123"
    });
    expect(goodRes.status).toBe(200);
    expect(goodRes.body.token).toBeTruthy();
  });

  test("Protected routes reject missing/expired JWT tokens and return profile on valid JWT", async () => {
    const noTokenRes = await request(app).get("/api/auth/me");
    expect(noTokenRes.status).toBe(401);

    const expiredToken = jwt.sign(
      { id: "507f1f77bcf86cd799439011", role: "customer" },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.message).toMatch(/expired/i);

    const reg = await request(app).post("/api/auth/register").send({
      name: "Kavya Rao",
      email: "kavya@vastraatest.in",
      password: "Password123"
    });

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${reg.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe("kavya@vastraatest.in");
  });

  test("PUT /api/auth/profile and PUT /api/auth/change-password update user state", async () => {
    const reg = await request(app).post("/api/auth/register").send({
      name: "Riya",
      email: "riya@vastraatest.in",
      password: "OldPassword1"
    });

    const profRes = await request(app)
      .put("/api/auth/profile")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({
        name: "Riya Kapoor",
        phone: "9876543210",
        address: {
          street: "12 Residency Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560025"
        }
      });

    expect(profRes.status).toBe(200);
    expect(profRes.body.user.name).toBe("Riya Kapoor");
    expect(profRes.body.user.address.postalCode).toBe("560025");

    const passRes = await request(app)
      .put("/api/auth/change-password")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2"
      });
    expect(passRes.status).toBe(200);

    const loginNew = await request(app).post("/api/auth/login").send({
      email: "riya@vastraatest.in",
      password: "NewPassword2"
    });
    expect(loginNew.status).toBe(200);
  });
});
