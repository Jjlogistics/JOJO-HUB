import { User } from '../models/userSchema.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { sendVerificationEmail } from '../config/email.js';

// create a new user api controller
export const addUser = async (req, res) => {
    try {
        // destructure the request body to get the user data
        const { image, userName, email, password, role, confirmPassword } = req.body;

        // check if all required fields are provided
        if (!userName || !email || !password || !role || !confirmPassword) {
            return res.status(400).json({
                status: "error",
                message: "Please provide all required fields"});
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                status: "error",
                message: "Password and confirm password do not match"
            });
        }

        // check for duplicate email
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(409).json({
                status: "error",
                message: "Email already registered"
            });
        }

        // hash the password before saving to the database
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // create a new user object (confirmPassword is not stored)
        const newUser = {
            image,
            userName,
            email: email.toLowerCase(),
            password: hashedPassword,
            role,
            isVerified: false,
        };

        // create a new user document in the database using the User model
        const user = await User.create(newUser);

        // generate email verification token and link
        const verificationToken = jwt.sign(
            { id: user._id, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        const verificationLink = `${process.env.CLIENT_URL || "http://localhost:5173"}/verify-email/${verificationToken}`;

        // send verification email (non-fatal if it fails in development)
        try {
            await sendVerificationEmail(user, verificationLink);
        } catch (emailError) {
            console.warn("Verification email could not be sent, marking user as unverified.", emailError);
        }

        // mark as verified in non-production environments for local development
        if (process.env.NODE_ENV !== "production" && !user.isVerified) {
            user.isVerified = true;
            await user.save();
        }

        // generate access token for the newly registered user
        const accessToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '15m' });

        // return a success response with the created user data
        res.status(201).json({
            status: "success",
            message: "User registered successfully",
            data: {
                id: user._id,
                userName: user.userName,
                email: user.email,
                role: user.role,
                isVerified: user.isVerified,
            },
            token: accessToken,
        });

    } catch (error) {
        // handle duplicate key error from concurrent registration
        if (error.code === 11000) {
            return res.status(409).json({
                status: "error",
                message: "Email already registered"
            });
        }
        res.status(500).json({
            status: "error",
            message: `Error adding user: ${error.message}`,
        });
    }
}

// login a user api controller
export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email }).select("+password"); // include password field when querying

        if (!user) {
            return res.status(404).json({
                status: "error",
                message: "User not found"
            });
        }

        const isPasswordValid = await user.comparePassword(password);

        if (!isPasswordValid) {
            return res.status(401).json({
                status: "error",
                message: "Invalid password"
            });
        }

        // generate a JWT token for the authenticated user

        const accessToken = generateAccessToken({id: user._id})
        const refreshToken = generateRefreshToken({id: user._id})

        // store token using the HttpOnly XSS(cross site scripting )
        res.cookie('refreshToken', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "Production"? true : false,
            sameSite: "strict",
            maxAge: 7 * 24 * 60 * 60 * 1000  //changing 7days to milliseconds

        });

        return res.status(200).json({
            status: "success",
            message: "User logged in successfully",
            data: user,
            token
        });

    }catch (error) {
       return res.status(500).json({
            status: "error",
            message: `Error logging in user: ${error.message}`
       });
    }
}


// dashboard api controller
export const dashboard = async (req, res) => {
    const user = req.user; // Access the authenticated user from the request object
    try {
        return res.status(200).json({
            status: 'Success',
            message: 'Dashboard data retrieved successfully',
            data: user
        });
    } catch (error) {
        return res.status(500).json({
            status: 'Failed',
            message: `Error retrieving dashboard data: ${error.message}`
        });
    }
}

export const refreshTokenRoute = (req,res)=>{
    const token = req.cookies.refreshToken

    if(!token) return res.sendStatus(401);
    

    jwt.verify(token, process.env.JWT_SECRET, (err, user)=>{
            if(err) return res.sendStatus(403);

            const accessToken = generateAccessToken(user); //generates a new accessToken

            res.json({
                accessToken   //send the updated access token in the response 
            })
        })
}

// email verification controller
export const verifyEmail = async (req, res) => {
    try {
        // get the request token from req.params
        const { token: verificationToken } = req.params;
        // decode the token(encrypted server token and client token)
        const decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);

        // make the id of the user to be the decorded id 
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        user.isVerified = true;
        user.verificationToken = undefined;
        await user.save();

        return res.redirect(`${process.env.CLIENT_URL || "http://localhost:5173"}/login`);
    } catch (error) {
        return res.status(400).json({ status: "fail", message: "Invalid or expired token." })
    }
};

// updating a user using by email
export const updateUser = async (req, res) => {
    try {
        const { email } = req.params;
        const updateData = req.body

        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            updateData,
            { new: true }
        ).select("-password")

        if (!user) {
            return res.status(404).json({
                status: "failed",
                message: `User with the email: ${email} not found`
            })
        }

        res.status(200).json({
            status: "success",
            message: `User with the email: ${email} updated successfully`,
            data: user
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `internal server error : ${err}`
        })
    }
}

export const deleteUser = async (req, res) => {
    try {
        const { email } = req.params;

        const user = await User.findOneAndDelete({ email: email.toLowerCase() });
        if (!user) {
            return res.status(404).json({
                status: "failed",
                message: `user with the email: ${email} not found`
            })
        }

        res.status(200).json({
            status: "success",
            message: `user with the ${email} deleted`
        })
    } catch (err) {
        res.status(500).json({
            status: "failed",
            message: `internal server error ${err}`
        })
    }
}