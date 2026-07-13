import express from 'express';
import { graphqlHTTP } from "express-graphql";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import cors from "cors";
import { GraphQLBoolean, GraphQLEnumType, GraphQLID, GraphQLInputObjectType, GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLObjectType, GraphQLSchema, GraphQLString, GraphQLUnionType } from 'graphql';
import mongoose from 'mongoose';

interface AuthUser {
  id: string;
  email: string;
}

export function getUserFromToken(authHeader?: string): AuthUser | null {
  if (!authHeader) return null;

  if (!authHeader.startsWith("Bearer ")) {
    console.log("Invalid auth header format");
    return null;
  }

  const token = authHeader.split(" ")[1];
  try {
    return jwt.verify(
      token,
      process.env.JWT_SECRET as string
    ) as AuthUser;
  } catch (error) {
    return null;
  }
}

dotenv.config();
const app = express();

const mongoURI = process.env.MONGODB_URI ?? "";
mongoose.connect(mongoURI).then(()=>console.log("Connected to MongoDB Server"))
.catch((err)=>console.log(err));

const applicationsData=[];

const salaryType = new GraphQLObjectType({
    name:"Salary",
    fields:{
        min:{type:new GraphQLNonNull(GraphQLInt)},
        max:{type:new GraphQLNonNull(GraphQLInt)}
    }
});

const JobStatusEnum = new GraphQLEnumType({
  name: "JobStatus",
  values: {
    Open: { value: "open" },
    Closed: { value: "closed" },
    Draft: { value: "draft" }
  }
});

const JobTypeEnum = new GraphQLEnumType({
  name: "JobType",
  values: {
    Full_time: { value: "Full-time" },
    Part_time: { value: "Part-time" },
    Intern: { value: "Intern" },
    Contract: { value: "Contract" }
  }
});

const JobLocationEnum = new GraphQLEnumType({
  name: "JobLocation",
  values: {
    Remote: { value: "Remote" },
    Chennai: { value: "Chennai" },
    Coimbatore: { value: "Coimbatore" },
    Bangalore: { value: "Bangalore" }
}})

const jobType = new GraphQLObjectType({
    name:"Job",
    fields:{
        id:{type:new GraphQLNonNull(GraphQLID)},
        title:{type: new GraphQLNonNull(GraphQLString)},
        companyName:{type: new GraphQLNonNull(GraphQLString)},
        salary:{type:salaryType},
        status:{type:JobStatusEnum},
        type:{type:JobTypeEnum},
        location:{type:JobLocationEnum},
        isApplied:{type: new GraphQLNonNull(GraphQLBoolean)}
    }
})

const user = new GraphQLObjectType({
   name:"User",
   fields:{
     id:{type:GraphQLID},
     name:{type:GraphQLString},
     email:{type:GraphQLString},
     phone:{type:GraphQLInt}
   }
})


const JobFilter = new GraphQLInputObjectType({
  name: "JobFilter",
  fields: {
    jobType: { type: JobTypeEnum },
    location: { type: JobLocationEnum },
    jobStatus: { type: JobStatusEnum },
    search: { type: GraphQLString }
  }
});


const ApplyInput = new GraphQLInputObjectType({
  name: "ApplyInput",
  fields: {
    jobId: { type: new GraphQLNonNull(GraphQLID) },
    name: { type: new GraphQLNonNull(GraphQLString) },
    email: { type: new GraphQLNonNull(GraphQLString) },
    coverLetter: { type: GraphQLString }
  }
});

const ApplicationType = new GraphQLObjectType({
  name: "Application",
  fields: {
    id: { type: GraphQLID },
    jobId: { type: GraphQLID },
    name: { type: GraphQLString },
    email: { type: GraphQLString },
    coverLetter: {type: GraphQLString},
    message: { type: GraphQLString }
  }
});

const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },

    companyName: {
      type: String,
      required: true,
    },

    salary: {
      min: {
        type: Number,
      },
      max: {
        type: Number,
      },
      currency: {
        type: String,
        default: "INR",
      },
    },

    status: {
      type: String,
      enum: ["Open", "Closed", "Draft"],
      default: "Open",
    },

    type: {
      type: String,
      enum: ["Full_Time", "Part_Time", "Contract", "Intern"],
    },

    location: {
      type: String,
      enum: ["Remote", "Chennai", "Coimbatore", "Bangalore"],
    },

    isApplied: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

const userSchema = new mongoose.Schema({
  email:{
    type:String,
    required: true,
    unique:true,
  },
  password:{
    type:String,
    required:true,
    unique:true
  }
})

const Job = mongoose.model("Job", jobSchema);
const User = mongoose.model("User", userSchema);

const RootQuery = new GraphQLObjectType({
  name: "RootQueryType",

  fields: {
    jobs: {
      type: new GraphQLList(jobType),

      args: {
        filter: { type: JobFilter },
      },

      async resolve(parent, args) {
        const query: any = {};

        if (args.filter?.jobType) {
          query.type = args.filter.jobType;
        }

        if (args.filter?.location) {
          query.location = args.filter.location;
        }

        if (args.filter?.jobStatus) {
          query.status = args.filter.jobStatus;
        }

        if (args.filter?.search) {
          query.$or = [
            {
              title: {
                $regex: args.filter.search,
                $options: "i",
              },
            },
            {
              companyName: {
                $regex: args.filter.search,
                $options: "i",
              },
            },
          ];
        }

        return await Job.find(query);
      },
    },

    job: {
      type: jobType,

      args: {
        id: { type: new GraphQLNonNull(GraphQLID) },
      },

      async resolve(parent, args) {
        return await Job.findById(args.id);
      },
    },
  },
});

const RootMutation = new GraphQLObjectType({
  name: "RootMutationType",
  fields: {
    applyToJob: {
      type: ApplicationType,
      args: {
        input: { type: new GraphQLNonNull(ApplyInput) }
      },
      resolve(parent, args, context) {
        console.log(context);
        if(!context.user){
          throw new Error("Unauthorized. Please Login first.")
        }
        const selectedJob = Job.findById(args.input.id);

        if (!selectedJob) {
          throw new Error("Job not found");
        }

        const newApplication = {
          id: String(applicationsData.length + 1),
          jobId: args.input.jobId,
          name: args.input.name,
          email: args.input.email,
          coverLetter: args.input.coverLetter,
          message: "Application submitted successfully"
        };

        applicationsData.push(newApplication);

        return newApplication;
      }
    }
  }
});
const schema = new GraphQLSchema({
    query:RootQuery,
    mutation:RootMutation
})

app.use(cors())
app.use(express.json());

app.use("/graphql", graphqlHTTP((req)=>({schema:schema, graphiql:{headerEditorEnabled:true},  context:{user:getUserFromToken(req.headers.authorization)}})));
app.post("/signup", async (req, res) => {
  try {

    const { email, password } = req.body;

    const existingUser = await User.findOne({email});

    if(existingUser){
      return res.status(400).json({
        message:"User Already Exists"
      })
    }

    const user = await User.create({
      email,
      password,
    });
    return res.status(201).json(user);
  } catch (error) {
    console.error("SIGNUP ERROR:", error);
    return res.status(500).json({
      message:
        error instanceof Error
          ? error.message
          : "Internal Server Error",
    });
  }
});
app.post("/login", async(req,res)=>{
  try{
    const {email,password}= req.body;
    let user = await User.findOne({email});
    if(!user){
      return res.status(400).json({
      message:"User Not Found"
    })
    }
    if(user.password!==password){
      return res.status(400).json({
        message:"Invalid Password"
      })
    }
    return res.status(200).json({
      id:user._id,
      email:user.email
    })
  }
  catch(error){
    res.status(500).json({
      message:(error instanceof Error) ? error.message: 'Internal Server Error',
    })
  }
})

app.listen(4000, ()=>{
    console.log("Server Running")
})