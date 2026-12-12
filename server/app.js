import express from "express";
import cors from "cors"

const app = express();

app.use(cors());
app.use(express.json())


app.get("/api/health", (req,res)=>res.json({status:"ok",service:"simple-fullstack-api"}));

app.post("/hello" ,(req,res)=>{
    const name = req.body?.name;
    if (typeof name !== "string" || !name.trim() || name.length > 100) return res.status(400).json({error:"Name must contain 1–100 characters."});

    res.json({
        message: `hello my name is ${name}`
    })

})

export default app