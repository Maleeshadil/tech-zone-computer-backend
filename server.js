import app from "./app.js";
import { startReviewRequestScheduler } from "./services/reviewRequestScheduler.js";

const PORT = process.env.PORT || 8000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  startReviewRequestScheduler();
});