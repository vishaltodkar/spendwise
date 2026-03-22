import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const notificationSchema = new mongoose.Schema(
  {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
    push: { type: Boolean, default: false }
  },
  { _id: false }
);

const budgetSchema = new mongoose.Schema(
  {
    monthly: { type: Number, default: 0 },
    perOrder: { type: Number, default: 0 }
  },
  { _id: false }
);

const preferencesSchema = new mongoose.Schema(
  {
    currency: { type: String, default: "INR" },
    timezone: { type: String, default: "Asia/Kolkata" },
    defaultPlatforms: {
      type: [String],
      default: [],
      enum: ["zomato", "swiggy", "ubereats", "blinkit", "zepto"]
    },
    notifications: { type: notificationSchema, default: () => ({}) },
    budgetLimits: { type: budgetSchema, default: () => ({}) }
  },
  { _id: false }
);

const subscriptionSchema = new mongoose.Schema(
  {
    plan: { type: String, enum: ["free", "premium"], default: "free" },
    features: {
      type: [String],
      default: ["basic-analytics"]
    }
  },
  { _id: false }
);

const statsSchema = new mongoose.Schema(
  {
    totalOrders: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    averageOrderValue: { type: Number, default: 0 },
    favoriteRestaurant: { type: String, default: null }
  },
  { _id: false }
);

const accountStatusSchema = new mongoose.Schema(
  {
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },
    lastLogin: { type: Date }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    preferences: { type: preferencesSchema, default: () => ({}) },
    accountStatus: { type: accountStatusSchema, default: () => ({}) },
    subscription: { type: subscriptionSchema, default: () => ({}) },
    stats: { type: statsSchema, default: () => ({}) }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

userSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.lastName}`.trim();
});

userSchema.virtual("memberSince").get(function () {
  return this.createdAt;
});

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.correctPassword = async function (candidatePassword) {
  if (!this.password) {
    await this.constructor.findById(this._id).select("+password");
  }
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.updateStats = function ({
  orderValue = 0,
  favoriteRestaurant
}) {
  this.stats.totalOrders += 1;
  this.stats.totalSpent += orderValue;
  this.stats.averageOrderValue =
    this.stats.totalOrders > 0
      ? this.stats.totalSpent / this.stats.totalOrders
      : 0;
  if (favoriteRestaurant) {
    this.stats.favoriteRestaurant = favoriteRestaurant;
  }
  return this.save();
};

export default mongoose.models.User || mongoose.model("User", userSchema);
