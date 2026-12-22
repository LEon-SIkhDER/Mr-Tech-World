import axios from "axios";

const axiosInstance = axios.create({
    baseURL: process.env.NEXT_PUBLIC_BASE_API,
    timeout: 10000,
});

export default axiosInstance;
